//! Outbound adapter for `AiProvider`, backed by `rig-core` (ADR-026 —
//! supersedes the earlier hand-written per-provider HTTP clients now that a
//! mature Rust-native framework covers the same ground plus RAG for free).

pub mod chunking;
pub mod embeddings;
pub mod pipeline;
pub mod reindex;
pub mod tools;

use futures_util::stream::{BoxStream, StreamExt};
use rig_agent::agent::MultiTurnStreamItem;
use rig_agent::run::response::PromptError;
use rig_agent::streaming::{Item, StreamEvent};
use rig_agent::{Agent, AgentBuilder};
use rig_core::DynModel;
use rig_core::completion::Message;
use rig_core::error::ErrorReport;
use rig_core::operation::Completion;
use rig_core::providers::{anthropic, gemini, openai};
use sqlx::PgPool;
use url::Url;

use crate::app::ports::{AiRequest, AiUsage, Role};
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
        AiProviderKind::Gemini => "GEMINI_API_KEY",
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
/// How long the provider asked to wait before asking again, when the failure was a rate limit.
fn rate_limit_wait(err: &PromptError) -> Option<std::time::Duration> {
    let report = match err {
        PromptError::Provider(provider_error) => ErrorReport::from(provider_error),
        PromptError::Report(report) => report.clone(),
        _ => return None,
    };
    if report.http_status != Some(429) {
        return None;
    }
    let asked = report
        .retry_after(std::time::SystemTime::now())
        .unwrap_or(RATE_LIMIT_DEFAULT_WAIT);
    Some(asked.min(RATE_LIMIT_MAX_WAIT))
}

/// A free provider key is limited per minute; one short wait often clears it, a long one is better told to the owner.
const RATE_LIMIT_DEFAULT_WAIT: std::time::Duration = std::time::Duration::from_secs(3);
const RATE_LIMIT_MAX_WAIT: std::time::Duration = std::time::Duration::from_secs(15);

fn map_prompt_error(provider: &str, err: PromptError) -> AppError {
    let status = match &err {
        PromptError::Provider(provider_error) => provider_error.provider_response_status(),
        PromptError::Report(report) => report.provider_response_status(),
        _ => None,
    };
    if status == Some(reqwest::StatusCode::TOO_MANY_REQUESTS) {
        AppError::AiRateLimited(format!("{provider} rate-limited this request: {err}"))
    } else {
        AppError::Ai(format!("{provider} returned an error: {err}"))
    }
}

/// Both tools (list-recent, search) or neither — Cmd+K chat always wants
/// both, single-shot editor actions (`complete`) never want either, so there's
/// no case in between worth a finer-grained parameter.
type ChatTools = (ListRecentPostsTool, SearchPostsTool);

/// Re-validates the *resolved* address of `base_url` on every request, since
/// `AiSettings::validate` only checks the literal host at save time and can't
/// catch DNS rebinding.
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

/// The configured provider's completion model, erased to the completion
/// operation so one agent builder serves every provider. OpenAI-compatible
/// endpoints get their resolved address re-checked first (SSRF guard).
pub(crate) async fn completion_model(
    settings: &AiSettings,
    api_key: String,
) -> Result<DynModel<Completion>, AppError> {
    Ok(match settings.provider {
        AiProviderKind::Anthropic => anthropic::Anthropic::new(api_key)
            .completion(settings.model.clone())
            .into(),
        AiProviderKind::Gemini => gemini::GeminiConfig::new(api_key)
            .client()
            .completion(settings.model.clone())
            .into(),
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {
            let mut config = openai::OpenAIConfig::new(api_key);
            if let Some(base_url) = openai_base_url(settings) {
                validate_resolved_base_url(base_url).await?;
                config = config.with_base_url(base_url);
            }
            config.client().responses(settings.model.clone()).into()
        }
    })
}

fn provider_name(settings: &AiSettings) -> &'static str {
    match settings.provider {
        AiProviderKind::Anthropic => "anthropic",
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => "openai",
        AiProviderKind::Gemini => "gemini",
    }
}

fn build_agent(
    model: DynModel<Completion>,
    preamble: &str,
    max_tokens: u64,
    tools: Option<ChatTools>,
) -> Agent {
    let builder = AgentBuilder::new(model)
        .preamble(preamble)
        .max_tokens(max_tokens);
    match tools {
        Some((list_recent, search)) => builder.tool(list_recent).tool(search).build(),
        None => builder.build(),
    }
}

/// Runs one request end to end. `max_turns(4)` allows a tool call plus a
/// follow-up call that uses the result, plus headroom for the model calling
/// both tools in the same turn — harmless when the agent has no tools
/// attached, since there's nothing for it to loop on either way.
/// A finished completion: the model's text and what producing it used.
pub struct Completed {
    pub text: String,
    pub usage: AiUsage,
}

/// The provider's counters as the usage log stores them; an unreported counter is 0.
pub(crate) fn usage_of(usage: &rig_core::completion::Usage) -> AiUsage {
    AiUsage {
        input_tokens: usage.input_tokens.unwrap_or(0),
        output_tokens: usage.output_tokens.unwrap_or(0),
        cost_usd: usage.cost.as_ref().map(|cost| cost.total),
    }
}

async fn run(
    settings: &AiSettings,
    req: AiRequest,
    tools: Option<ChatTools>,
) -> Result<Completed, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let max_tokens = u64::from(req.max_tokens);
    let (preamble, history, prompt) = split_request(req);
    let model = completion_model(settings, api_key).await?;
    let agent = build_agent(model, &preamble, max_tokens, tools);
    let mut waited = false;
    loop {
        let result = agent
            .prompt(prompt.clone())
            .history(history.clone())
            .max_turns(4)
            .await;
        match result {
            Ok(response) => {
                return Ok(Completed {
                    usage: usage_of(&response.usage),
                    text: response.output(),
                });
            }
            Err(err) => match rate_limit_wait(&err) {
                Some(wait) if !waited => {
                    waited = true;
                    tracing::warn!(
                        wait_ms = wait.as_millis() as u64,
                        "the AI provider rate-limited the request; trying once more"
                    );
                    tokio::time::sleep(wait).await;
                }
                _ => return Err(map_prompt_error(provider_name(settings), err)),
            },
        }
    }
}

/// Resolves the `base_url` to pass to the OpenAI client builder — only
/// meaningful (and only ever set) for the `OpenAiCompatible` provider kind.
fn openai_base_url(settings: &AiSettings) -> Option<&str> {
    (settings.provider == AiProviderKind::OpenAiCompatible)
        .then_some(settings.base_url.as_deref())
        .flatten()
}

/// One step of a streamed answer: a piece of text, then the call's usage once it ends.
pub enum Streamed {
    Text(String),
    Finished(AiUsage),
}

/// Starts one completion against the configured provider and yields it as it is written.
/// Setup problems (no key, a refused address) fail here, before any text; a failure
/// mid-answer arrives as the stream's `Err`.
pub async fn stream(
    settings: &AiSettings,
    req: AiRequest,
) -> Result<BoxStream<'static, Result<Streamed, AppError>>, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let max_tokens = u64::from(req.max_tokens);
    let (preamble, history, prompt) = split_request(req);
    let model = completion_model(settings, api_key).await?;
    let agent = build_agent(model, &preamble, max_tokens, None);
    let provider = provider_name(settings);
    let steps = agent.prompt(prompt).history(history).max_turns(1).stream();
    Ok(steps
        .filter_map(move |step| async move {
            match step {
                Ok(MultiTurnStreamItem::StreamAssistantItem(Item::Event(StreamEvent::Text {
                    text,
                    ..
                }))) => Some(Ok(Streamed::Text(text))),
                Ok(MultiTurnStreamItem::FinalResponse(response)) => {
                    Some(Ok(Streamed::Finished(usage_of(&response.usage))))
                }
                Ok(_) => None,
                Err(err) => Some(Err(map_prompt_error(provider, err))),
            }
        })
        .boxed())
}

/// Runs one completion against the configured provider.
pub async fn complete(settings: &AiSettings, req: AiRequest) -> Result<Completed, AppError> {
    run(settings, req, None).await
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
) -> Result<Completed, AppError> {
    let tools = (
        ListRecentPostsTool::new(pool.clone()),
        SearchPostsTool::new(pool.clone()),
    );
    run(settings, req, Some(tools)).await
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
