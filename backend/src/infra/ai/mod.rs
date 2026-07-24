//! Outbound adapter for `AiProvider`, backed by `rig-core` (ADR-026 —
//! supersedes the earlier hand-written per-provider HTTP clients now that a
//! mature Rust-native framework covers the same ground plus RAG for free).

pub mod chunking;
pub mod embeddings;
pub mod pipeline;
pub mod tools;

use rig_core::agent::Agent;
use rig_core::client::CompletionClient;
use rig_core::completion::{Message, Prompt, PromptError};
use rig_core::providers::{anthropic, openai};
use sqlx::PgPool;
use url::Url;

use crate::app::ports::{AiRequest, Role};
use crate::domain::{AiProviderKind, AiSettings, is_disallowed_ip};
use crate::error::AppError;
use tools::{ListRecentPostsTool, SearchPostsTool};

/// Resolves the API key actually used for a live request. An env var
/// (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY`), if set, always wins over whatever's
/// stored in `site_settings` — an opt-in for keeping the key out of the database
/// entirely, without complicating the default UI-editable path.
pub fn resolve_api_key(settings: &AiSettings) -> Option<String> {
    let env_var = match settings.provider {
        AiProviderKind::Anthropic => "ANTHROPIC_API_KEY",
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => "OPENAI_API_KEY",
    };
    std::env::var(env_var)
        .ok()
        .or_else(|| settings.api_key.clone())
}

/// Leading `Role::System` messages become the agent's preamble (rig has no
/// per-message system role — Anthropic and OpenAI both take "system" as
/// out-of-band context, which is exactly what a preamble is). The trailing
/// message is always the live user turn (see `api/ai.rs` call sites, which
/// never build a request that doesn't end that way) and becomes the prompt;
/// everything in between is prior conversation history.
fn split_request(req: AiRequest) -> (String, Vec<Message>, Message) {
    let preamble = req
        .messages
        .iter()
        .filter(|m| m.role == Role::System)
        .map(|m| m.content.as_str())
        .collect::<Vec<_>>()
        .join("\n\n");

    let mut turns: Vec<Message> = req
        .messages
        .into_iter()
        .filter(|m| m.role != Role::System)
        .map(|m| match m.role {
            Role::User => Message::user(m.content),
            Role::Assistant => Message::assistant(m.content),
            Role::System => unreachable!("system messages were filtered out above"),
        })
        .collect();

    let prompt = turns.pop().unwrap_or_else(|| Message::user(""));
    (preamble, turns, prompt)
}

/// Maps a failed prompt into the right `AppError` variant. A 429 is
/// expected/transient — not a bug — so it gets its own variant
/// (`AiRateLimited`), which the web edge maps to "wait and retry" (429)
/// instead of the generic `Ai` error's "something is broken" (502).
fn map_prompt_error(provider: &str, err: PromptError) -> AppError {
    if err.provider_response_status() == Some(reqwest::StatusCode::TOO_MANY_REQUESTS) {
        AppError::AiRateLimited(format!("{provider} rate-limited this request: {err}"))
    } else {
        AppError::Ai(format!("{provider} returned an error: {err}"))
    }
}

/// Both tools (list-recent, search) or neither — Cmd+K chat always wants
/// both, single-shot editor actions (`complete`) never want either, so there's
/// no case in between worth a finer-grained parameter.
type ChatTools = (ListRecentPostsTool, SearchPostsTool);

/// Builds the Anthropic agent for one request, with or without tools attached.
/// A separate function per provider (rather than one generic over
/// `CompletionModel`) because building the client itself — API key, and for
/// OpenAI-compatible, a custom `base_url` — differs per provider; unifying
/// just this part would trade a little duplication here for a lot of generic
/// plumbing everywhere else.
fn build_anthropic_agent(
    api_key: String,
    model: &str,
    preamble: &str,
    max_tokens: u64,
    tools: Option<ChatTools>,
) -> Result<Agent<anthropic::completion::CompletionModel>, AppError> {
    let client = anthropic::Client::builder()
        .api_key(api_key)
        .build()
        .map_err(|e| AppError::Ai(format!("anthropic client build failed: {e}")))?;
    let builder = client
        .agent(model)
        .preamble(preamble)
        .max_tokens(max_tokens);
    Ok(match tools {
        Some((list_recent, search)) => builder.tool(list_recent).tool(search).build(),
        None => builder.build(),
    })
}

/// Re-validates the *resolved* address of an OpenAI-compatible `base_url` at request
/// time. `AiSettings::validate` only checks the literal host string when settings are
/// saved, which can't catch DNS rebinding — a hostname that resolves safely at save
/// time but to an internal address later. Re-resolving on every request narrows that
/// gap down to the brief window between this resolve and the client's own connect,
/// instead of leaving a single save-time check as the only defense indefinitely.
async fn validate_resolved_base_url(raw: &str) -> Result<(), AppError> {
    let url = Url::parse(raw).map_err(|_| AppError::Ai("base_url is not a valid URL".into()))?;
    let host = url
        .host_str()
        .ok_or_else(|| AppError::Ai("base_url must include a host".into()))?;
    let port = url.port_or_known_default().unwrap_or(443);
    let addrs = tokio::net::lookup_host((host, port))
        .await
        .map_err(|e| AppError::Ai(format!("could not resolve base_url host: {e}")))?;
    for addr in addrs {
        if is_disallowed_ip(addr.ip()) {
            return Err(AppError::Ai(
                "base_url resolves to a loopback, link-local, or private address".into(),
            ));
        }
    }
    Ok(())
}

/// Builds the OpenAI (or OpenAI-compatible) agent for one request. See
/// [`build_anthropic_agent`] for why this isn't unified across providers.
async fn build_openai_agent(
    api_key: String,
    base_url: Option<&str>,
    model: &str,
    preamble: &str,
    max_tokens: u64,
    tools: Option<ChatTools>,
) -> Result<Agent<openai::responses_api::ResponsesCompletionModel>, AppError> {
    let mut client_builder = openai::Client::builder().api_key(api_key);
    if let Some(base_url) = base_url {
        validate_resolved_base_url(base_url).await?;
        client_builder = client_builder.base_url(base_url);
    }
    let client = client_builder
        .build()
        .map_err(|e| AppError::Ai(format!("openai client build failed: {e}")))?;
    let builder = client
        .agent(model)
        .preamble(preamble)
        .max_tokens(max_tokens);
    Ok(match tools {
        Some((list_recent, search)) => builder.tool(list_recent).tool(search).build(),
        None => builder.build(),
    })
}

/// Runs the actual prompt against a built agent, regardless of provider or
/// whether it carries tools. `max_turns(4)` allows a tool call plus a
/// follow-up call that uses the result, plus headroom for the model calling
/// both tools in the same turn — harmless when the agent has no tools
/// attached, since there's nothing for it to loop on either way.
async fn run_agent<M: rig_core::completion::CompletionModel + 'static>(
    agent: Agent<M>,
    prompt: Message,
    history: Vec<Message>,
    provider_name: &str,
) -> Result<String, AppError> {
    agent
        .prompt(prompt)
        .history(history)
        .max_turns(4)
        .await
        .map_err(|e| map_prompt_error(provider_name, e))
}

/// Resolves the `base_url` to pass to the OpenAI client builder — only
/// meaningful (and only ever set) for the `OpenAiCompatible` provider kind.
fn openai_base_url(settings: &AiSettings) -> Option<&str> {
    (settings.provider == AiProviderKind::OpenAiCompatible)
        .then_some(settings.base_url.as_deref())
        .flatten()
}

/// Runs one completion against the configured provider.
pub async fn complete(settings: &AiSettings, req: AiRequest) -> Result<String, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let max_tokens = u64::from(req.max_tokens);
    let (preamble, history, prompt) = split_request(req);

    match settings.provider {
        AiProviderKind::Anthropic => {
            let agent =
                build_anthropic_agent(api_key, &settings.model, &preamble, max_tokens, None)?;
            run_agent(agent, prompt, history, "anthropic").await
        }
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {
            let agent = build_openai_agent(
                api_key,
                openai_base_url(settings),
                &settings.model,
                &preamble,
                max_tokens,
                None,
            )
            .await?;
            run_agent(agent, prompt, history, "openai").await
        }
    }
}

/// Like [`complete`], but attaches `list_recent_posts`/`search_posts` tools
/// (see `tools.rs`) so the model can answer questions retrieval structurally
/// can't — recency, exact-match lookups. Only Cmd+K chat uses this; `suggest`
/// and other single-shot editor actions have no use for tool access and stay
/// on the plain `complete` path.
pub async fn chat_complete_with_tools(
    settings: &AiSettings,
    pool: &PgPool,
    req: AiRequest,
) -> Result<String, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let max_tokens = u64::from(req.max_tokens);
    let (preamble, history, prompt) = split_request(req);
    let tools = Some((
        ListRecentPostsTool::new(pool.clone()),
        SearchPostsTool::new(pool.clone()),
    ));

    match settings.provider {
        AiProviderKind::Anthropic => {
            let agent =
                build_anthropic_agent(api_key, &settings.model, &preamble, max_tokens, tools)?;
            run_agent(agent, prompt, history, "anthropic").await
        }
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {
            let agent = build_openai_agent(
                api_key,
                openai_base_url(settings),
                &settings.model,
                &preamble,
                max_tokens,
                tools,
            )
            .await?;
            run_agent(agent, prompt, history, "openai").await
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings_with_key(provider: AiProviderKind, api_key: Option<&str>) -> AiSettings {
        AiSettings {
            provider,
            model: "test-model".to_owned(),
            api_key: api_key.map(str::to_owned),
            base_url: None,
        }
    }

    #[test]
    fn resolves_the_effective_api_key() {
        // All three scenarios live in one test — `cargo test` runs tests in
        // parallel threads by default, and this is the process-global
        // `ANTHROPIC_API_KEY` var, so splitting these across tests risks one
        // thread's `set_var` landing mid-assertion in another.
        unsafe { std::env::remove_var("ANTHROPIC_API_KEY") };

        let with_stored = settings_with_key(AiProviderKind::Anthropic, Some("stored-key"));
        assert_eq!(resolve_api_key(&with_stored).as_deref(), Some("stored-key"));

        let with_none = settings_with_key(AiProviderKind::Anthropic, None);
        assert_eq!(resolve_api_key(&with_none), None);

        unsafe { std::env::set_var("ANTHROPIC_API_KEY", "env-key") };
        assert_eq!(resolve_api_key(&with_stored).as_deref(), Some("env-key"));

        unsafe { std::env::remove_var("ANTHROPIC_API_KEY") };
    }

    #[test]
    fn splits_leading_system_messages_into_a_preamble_and_keeps_the_last_turn_as_the_prompt() {
        use crate::app::ports::AiMessage;

        let req = AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: "you are helpful".into(),
                },
                AiMessage {
                    role: Role::System,
                    content: "be concise".into(),
                },
                AiMessage {
                    role: Role::User,
                    content: "hi".into(),
                },
                AiMessage {
                    role: Role::Assistant,
                    content: "hello".into(),
                },
                AiMessage {
                    role: Role::User,
                    content: "how are you".into(),
                },
            ],
            max_tokens: 100,
        };

        let (preamble, history, prompt) = split_request(req);
        assert_eq!(preamble, "you are helpful\n\nbe concise");
        assert_eq!(history.len(), 2);
        assert_eq!(prompt, Message::user("how are you"));
    }
}
