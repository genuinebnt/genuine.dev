//! `EmbeddingProvider` adapter, backed by `rig-core`'s embedding models.
//!
//! Both configurable providers are forced to a fixed 1024-dimension output —
//! not each provider's native size — because `document_embeddings.embedding`
//! is a single `vector(1024)` column (see migration 0013's comment): Voyage's
//! Matryoshka models only accept a discrete `output_dimension` of
//! {256, 512, 1024, 2048}, while OpenAI's `text-embedding-3-*` models can
//! truncate to any dimension up to their native size, so 1024 is the largest
//! value both can actually produce.

use std::time::Duration;

use rig_core::DynModel;
use rig_core::operation::Embedding;
use rig_core::providers::{gemini, openai, voyageai};
use sqlx::PgPool;

use crate::app::ports::{Embedded, EmbeddingProvider, SiteSettingsRepository};
use crate::domain::{AiProviderKind, AiSettings, EmbeddingProviderKind, EmbeddingSettings};
use crate::error::AppError;
use crate::infra::ai_usage::{Call, Outcome};
use crate::infra::embeddings_repo::{self, RetrievedChunk, Scope};
use crate::infra::repo::PgSiteSettingsRepository;

/// The fixed output dimension every embedding row is stored at — see the
/// module doc comment for why this value specifically.
pub const EMBEDDING_DIMS: usize = 1024;

/// `site_settings` key `EmbeddingSettings` is stored under — shared with
/// `api::ai`'s future settings GET/PUT handlers so there's one place that
/// knows how to load this, not a load-with-fallback copied at each call site.
pub const SETTINGS_KEY: &str = "embedding_settings";

/// Loads the stored embedding settings, or the zero-config default if none
/// are stored yet or the stored value doesn't parse (surfaced as a warning,
/// not an error — a document save must never fail because embedding config
/// is broken).
pub async fn load_stored_settings(pool: &PgPool) -> EmbeddingSettings {
    let settings_repo = PgSiteSettingsRepository::new(pool.clone());
    let stored = match settings_repo.get(SETTINGS_KEY).await {
        Ok(value) => value,
        Err(err) => {
            tracing::warn!("failed to load {SETTINGS_KEY}: {err}");
            None
        }
    };
    let Some(value) = stored else {
        return EmbeddingSettings::default_unconfigured();
    };
    serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {SETTINGS_KEY} did not match EmbeddingSettings shape: {err}");
        EmbeddingSettings::default_unconfigured()
    })
}

/// The settings to embed with: what is stored, except that Gemini embeddings with no key of
/// their own borrow the chat model's Gemini key, since one Google key serves both. The borrowed
/// key is never written to the embedding settings.
pub async fn load_settings(pool: &PgPool) -> EmbeddingSettings {
    let mut settings = load_stored_settings(pool).await;
    if settings.provider == EmbeddingProviderKind::Gemini && settings.api_key.is_none() {
        settings.api_key = chat_gemini_key(pool).await;
    }
    settings
}

async fn chat_gemini_key(pool: &PgPool) -> Option<String> {
    let value = PgSiteSettingsRepository::new(pool.clone())
        .get("ai_settings")
        .await
        .ok()??;
    let chat: AiSettings = serde_json::from_value(value).ok()?;
    (chat.provider == AiProviderKind::Gemini)
        .then_some(chat.api_key)
        .flatten()
}

/// Resolves the API key actually used for a live request. Mirrors
/// `infra::ai::resolve_api_key`'s env-var-wins-over-stored-key precedent, with
/// dedicated env vars since embeddings are configured independently of chat.
pub fn resolve_api_key(settings: &EmbeddingSettings) -> Option<String> {
    let env_var = match settings.provider {
        EmbeddingProviderKind::Voyage => "VOYAGE_API_KEY",
        EmbeddingProviderKind::OpenAi => "OPENAI_EMBEDDING_API_KEY",
        // The same key as the chat provider: one Google key serves both.
        EmbeddingProviderKind::Gemini => "GEMINI_API_KEY",
    };
    std::env::var(env_var)
        .ok()
        .or_else(|| settings.api_key.clone())
}

/// The configured provider's embedding model, fixed to [`EMBEDDING_DIMS`]. Erased to
/// the embedding operation, since nothing downstream cares which provider it is.
fn embedding_model(settings: &EmbeddingSettings) -> Result<DynModel<Embedding>, AppError> {
    let api_key = resolve_api_key(settings).ok_or_else(|| {
        AppError::Ai("no API key configured for the active embedding provider".into())
    })?;
    let model = settings.model.clone();
    Ok(match settings.provider {
        EmbeddingProviderKind::Voyage => voyageai::VoyageAi::new(api_key)
            .embedding(model, Some(EMBEDDING_DIMS))
            .into(),
        EmbeddingProviderKind::OpenAi => openai::OpenAI::new(api_key)
            .embedding(model, Some(EMBEDDING_DIMS))
            .into(),
        EmbeddingProviderKind::Gemini => gemini::GeminiConfig::new(api_key)
            .client()
            .embedding(model, Some(EMBEDDING_DIMS))
            .into(),
    })
}

fn provider_name(settings: &EmbeddingSettings) -> &'static str {
    match settings.provider {
        EmbeddingProviderKind::Voyage => "voyage",
        EmbeddingProviderKind::OpenAi => "openai",
        EmbeddingProviderKind::Gemini => "gemini",
    }
}

/// How many chunks one reindex call carries. Gemini's free tier counts tokens per minute
/// (30,000 at the time of writing), so a hundred-chunk call can exceed it on its own.
pub fn reindex_batch_size(settings: &EmbeddingSettings) -> usize {
    match settings.provider {
        EmbeddingProviderKind::Gemini => 20,
        EmbeddingProviderKind::Voyage | EmbeddingProviderKind::OpenAi => 100,
    }
}

/// When an embedding call failed on the provider's limit for the minute, how long to wait before asking again: the
/// provider's own `retryDelay` (Gemini sends "58s"), else half a minute. `None` for every other failure, a spent day
/// among them: asking again within minutes is only refused again.
pub fn rate_limit_pause(err: &AppError) -> Option<Duration> {
    let AppError::Ai(message) = err else {
        return None;
    };
    if !message.contains(TOO_MANY) || message.contains(DAILY_QUOTA) {
        return None;
    }
    let asked = asked_to_wait(message).unwrap_or(DEFAULT_RATE_LIMIT_PAUSE);
    (asked <= MAX_RATE_LIMIT_PAUSE).then(|| asked.max(Duration::from_secs(1)))
}

/// The wait a refusal names, when it does.
fn asked_to_wait(message: &str) -> Option<Duration> {
    message
        .split_once("\"retryDelay\": \"")
        .and_then(|(_, rest)| rest.split_once('s'))
        .and_then(|(seconds, _)| seconds.trim().parse::<f64>().ok())
        .map(Duration::from_secs_f64)
}

/// The status of a refusal over a limit.
const TOO_MANY: &str = "429";

/// In the name of the quota Gemini says was used up, when it is the day's.
const DAILY_QUOTA: &str = "PerDay";
const DEFAULT_RATE_LIMIT_PAUSE: Duration = Duration::from_secs(30);
const MAX_RATE_LIMIT_PAUSE: Duration = Duration::from_secs(65);

/// One request to the embedding provider, written down for `call`.
async fn embed_texts(
    settings: &EmbeddingSettings,
    texts: Vec<String>,
    call: &Call,
) -> Result<Embedded, AppError> {
    let model = embedding_model(settings)?;
    let sent = call
        .sent(settings.provider.key(), &settings.model)
        .with_text(texts.iter().map(String::as_str));
    let response = match model.call(texts).await {
        Ok(response) => response,
        Err(error) => {
            let words = error.to_string();
            let error = AppError::Ai(format!(
                "{} embedding request failed: {words}",
                provider_name(settings)
            ));
            let outcome = if words.contains(TOO_MANY) {
                Outcome::of_limit(asked_to_wait(&words), &words)
            } else {
                Outcome::Failed
            };
            sent.refused(outcome, &words).await;
            return Err(error);
        }
    };
    let usage = super::usage_of(&response.usage);
    sent.ended(Outcome::Ok, &usage, &[]).await;
    // pgvector stores f32; the providers return f64 for precision they don't actually carry.
    Ok(Embedded {
        usage,
        vectors: response
            .embeddings
            .into_iter()
            .map(|e| e.vec.into_iter().map(|v| v as f32).collect())
            .collect(),
    })
}

/// The configured provider, with every request written down for one [`Call`].
pub struct RigEmbeddingProvider {
    settings: EmbeddingSettings,
    call: Call,
}

impl RigEmbeddingProvider {
    pub fn new(settings: EmbeddingSettings, call: Call) -> Self {
        Self { settings, call }
    }
}

impl EmbeddingProvider for RigEmbeddingProvider {
    async fn embed(&self, texts: Vec<String>) -> Result<Embedded, AppError> {
        embed_texts(&self.settings, texts, &self.call).await
    }
}

/// Top `limit` chunks by similarity to `query`, among rows embedded with the
/// currently-configured model, within `scope`. Callers pass the raw query text.
pub async fn search_similar(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    query: &str,
    limit: i64,
    scope: Scope,
    call: &Call,
) -> Result<Vec<RetrievedChunk>, AppError> {
    let query_vector = embed_query(settings, query, call).await?;
    embeddings_repo::nearest_chunks(pool, query_vector, &settings.model, limit, scope).await
}

/// One query's vector, in the configured model's space.
pub async fn embed_query(
    settings: &EmbeddingSettings,
    query: &str,
    call: &Call,
) -> Result<Vec<f32>, AppError> {
    embed_texts(settings, vec![query.to_owned()], call)
        .await?
        .vectors
        .pop()
        .ok_or_else(|| AppError::Ai("embedding provider returned no vector for the query".into()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings_with_key(
        provider: EmbeddingProviderKind,
        api_key: Option<&str>,
    ) -> EmbeddingSettings {
        EmbeddingSettings {
            provider,
            model: "test-model".to_owned(),
            api_key: api_key.map(str::to_owned),
        }
    }

    #[test]
    fn resolves_the_effective_api_key() {
        unsafe { std::env::remove_var("VOYAGE_API_KEY") };

        let with_stored = settings_with_key(EmbeddingProviderKind::Voyage, Some("stored-key"));
        assert_eq!(resolve_api_key(&with_stored).as_deref(), Some("stored-key"));

        let with_none = settings_with_key(EmbeddingProviderKind::Voyage, None);
        assert_eq!(resolve_api_key(&with_none), None);

        unsafe { std::env::set_var("VOYAGE_API_KEY", "env-key") };
        assert_eq!(resolve_api_key(&with_stored).as_deref(), Some("env-key"));

        unsafe { std::env::remove_var("VOYAGE_API_KEY") };
    }
}

#[cfg(test)]
mod rate_limit_tests {
    use super::*;

    fn failure(text: &str) -> AppError {
        AppError::Ai(format!("gemini embedding request failed: {text}"))
    }

    #[test]
    fn waits_for_the_delay_the_provider_asked_for() {
        let err = failure("status 429 Too Many Requests: { \"retryDelay\": \"58s\" }");
        assert_eq!(rate_limit_pause(&err), Some(Duration::from_secs(58)));
    }

    #[test]
    fn a_429_without_a_delay_waits_the_default() {
        assert_eq!(
            rate_limit_pause(&failure("status 429 Too Many Requests")),
            Some(DEFAULT_RATE_LIMIT_PAUSE)
        );
    }

    #[test]
    fn a_limit_that_lasts_longer_than_a_minute_is_not_waited_out() {
        let long = failure("status 429: \"retryDelay\": \"900s\"");
        assert_eq!(rate_limit_pause(&long), None);
        let spent_day = failure(
            "status 429: \"quotaId\": \"EmbedContentRequestsPerDayPerProjectPerModel-FreeTier\", \"retryDelay\": \"2s\"",
        );
        assert_eq!(rate_limit_pause(&spent_day), None);
    }

    #[test]
    fn other_failures_are_not_waited_out() {
        assert_eq!(rate_limit_pause(&failure("status 400 Bad Request")), None);
    }
}
