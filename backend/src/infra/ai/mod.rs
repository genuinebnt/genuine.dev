//! Outbound adapters for `AiProvider`. Hand-written thin JSON clients per
//! provider — not SDK crates (see `docs/ARCHITECTURE.md` decision log).

mod anthropic;
mod openai;

pub use anthropic::AnthropicProvider;
pub use openai::OpenAiProvider;

use crate::app::ports::{AiOutcome, AiProvider, AiRequest};
use crate::domain::{AiProviderKind, AiSettings};
use crate::error::AppError;

/// Maps a non-success HTTP response from a provider into the right `AppError`
/// variant. A 429 is expected/transient — not a bug — so it gets its own
/// variant (`AiRateLimited`) rather than being folded into the generic `Ai`
/// error, which the web edge maps to "something is broken" (502) instead of
/// "wait and retry" (429). Shared by both provider clients rather than
/// duplicated: the distinction matters equally to both.
pub(super) async fn provider_error(provider: &str, resp: reqwest::Response) -> AppError {
    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    if status == reqwest::StatusCode::TOO_MANY_REQUESTS {
        AppError::AiRateLimited(format!("{provider} rate-limited this request: {text}"))
    } else {
        AppError::Ai(format!("{provider} returned {status}: {text}"))
    }
}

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

/// Builds the configured provider and runs one request. Not `dyn AiProvider`:
/// `complete` is `async fn` in a trait, not object-safe on stable Rust without
/// boxing every future, and there's exactly one call site per request — a
/// match is simpler than either boxing or an `async-trait` macro dependency.
pub async fn complete(settings: &AiSettings, req: AiRequest) -> Result<AiOutcome, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;

    match settings.provider {
        AiProviderKind::Anthropic => {
            AnthropicProvider::new(api_key, settings.model.clone())
                .complete(req)
                .await
        }
        AiProviderKind::OpenAi => {
            OpenAiProvider::new(api_key, settings.model.clone(), None)
                .complete(req)
                .await
        }
        AiProviderKind::OpenAiCompatible => {
            OpenAiProvider::new(api_key, settings.model.clone(), settings.base_url.clone())
                .complete(req)
                .await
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
}
