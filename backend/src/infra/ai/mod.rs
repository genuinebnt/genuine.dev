//! Outbound adapter for `AiProvider`, backed by `rig-core` (ADR-026 —
//! supersedes the earlier hand-written per-provider HTTP clients now that a
//! mature Rust-native framework covers the same ground plus RAG for free).

pub mod chunking;
pub mod embeddings;
pub mod pipeline;
pub mod tools;

use rig_core::client::CompletionClient;
use rig_core::completion::{Message, Prompt, PromptError};
use rig_core::providers::{anthropic, openai};
use sqlx::PgPool;

use crate::app::ports::{AiRequest, Role};
use crate::domain::{AiProviderKind, AiSettings};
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

/// Runs one completion against the configured provider.
pub async fn complete(settings: &AiSettings, req: AiRequest) -> Result<String, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let max_tokens = u64::from(req.max_tokens);
    let (preamble, history, prompt) = split_request(req);

    match settings.provider {
        AiProviderKind::Anthropic => {
            let client = anthropic::Client::builder()
                .api_key(api_key)
                .build()
                .map_err(|e| AppError::Ai(format!("anthropic client build failed: {e}")))?;
            let agent = client
                .agent(settings.model.clone())
                .preamble(&preamble)
                .max_tokens(max_tokens)
                .build();
            agent
                .prompt(prompt)
                .history(history)
                .await
                .map_err(|e| map_prompt_error("anthropic", e))
        }
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {
            let mut builder = openai::Client::builder().api_key(api_key);
            if settings.provider == AiProviderKind::OpenAiCompatible
                && let Some(base_url) = settings.base_url.as_deref()
            {
                builder = builder.base_url(base_url);
            }
            let client = builder
                .build()
                .map_err(|e| AppError::Ai(format!("openai client build failed: {e}")))?;
            let agent = client
                .agent(settings.model.clone())
                .preamble(&preamble)
                .max_tokens(max_tokens)
                .build();
            agent
                .prompt(prompt)
                .history(history)
                .await
                .map_err(|e| map_prompt_error("openai", e))
        }
    }
}

/// Like [`complete`], but attaches `list_recent_posts`/`search_posts` tools
/// (see `tools.rs`) so the model can answer questions retrieval structurally
/// can't — recency, exact-match lookups. Only Cmd+K chat uses this; `suggest`
/// and other single-shot editor actions have no use for tool access and stay
/// on the plain `complete` path. `max_turns(4)` allows a tool call plus a
/// follow-up call that uses the result, plus headroom for the model calling
/// both tools in the same turn.
pub async fn chat_complete_with_tools(
    settings: &AiSettings,
    pool: &PgPool,
    req: AiRequest,
) -> Result<String, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let max_tokens = u64::from(req.max_tokens);
    let (preamble, history, prompt) = split_request(req);
    let list_recent = ListRecentPostsTool::new(pool.clone());
    let search = SearchPostsTool::new(pool.clone());

    match settings.provider {
        AiProviderKind::Anthropic => {
            let client = anthropic::Client::builder()
                .api_key(api_key)
                .build()
                .map_err(|e| AppError::Ai(format!("anthropic client build failed: {e}")))?;
            let agent = client
                .agent(settings.model.clone())
                .preamble(&preamble)
                .max_tokens(max_tokens)
                .tool(list_recent)
                .tool(search)
                .build();
            agent
                .prompt(prompt)
                .history(history)
                .max_turns(4)
                .await
                .map_err(|e| map_prompt_error("anthropic", e))
        }
        AiProviderKind::OpenAi | AiProviderKind::OpenAiCompatible => {
            let mut builder = openai::Client::builder().api_key(api_key);
            if settings.provider == AiProviderKind::OpenAiCompatible
                && let Some(base_url) = settings.base_url.as_deref()
            {
                builder = builder.base_url(base_url);
            }
            let client = builder
                .build()
                .map_err(|e| AppError::Ai(format!("openai client build failed: {e}")))?;
            let agent = client
                .agent(settings.model.clone())
                .preamble(&preamble)
                .max_tokens(max_tokens)
                .tool(list_recent)
                .tool(search)
                .build();
            agent
                .prompt(prompt)
                .history(history)
                .max_turns(4)
                .await
                .map_err(|e| map_prompt_error("openai", e))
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
