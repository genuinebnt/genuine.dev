//! `EmbeddingProvider` adapter, backed by `rig-core`'s embedding clients.
//!
//! Both configurable providers are forced to a fixed 1024-dimension output —
//! not each provider's native size — because `document_embeddings.embedding`
//! is a single `vector(1024)` column (see migration 0013's comment): Voyage's
//! Matryoshka models only accept a discrete `output_dimension` of
//! {256, 512, 1024, 2048}, while OpenAI's `text-embedding-3-*` models can
//! truncate to any dimension up to their native size, so 1024 is the largest
//! value both can actually produce.

use rig_core::client::EmbeddingsClient;
use rig_core::embeddings::EmbeddingModel as RigEmbeddingModel;
use rig_core::providers::{openai, voyageai};
use rig_core::vector_store::VectorStoreIndex;
use rig_core::vector_store::request::{SearchFilter, VectorSearchRequest};
use rig_postgres::{PgSearchFilter, PgVectorDistanceFunction, PostgresVectorStore};
use sqlx::PgPool;

use crate::app::ports::{EmbeddingProvider, SiteSettingsRepository};
use crate::domain::{EmbeddingProviderKind, EmbeddingSettings};
use crate::error::AppError;
use crate::infra::embeddings_repo::{RetrievedChunk, StoredDocument};
use crate::infra::repo::PgSiteSettingsRepository;

/// `document_embeddings` doubles as `rig-postgres`'s vector store table —
/// it already has the `id`/`embedding` columns `PostgresVectorStore` expects,
/// plus the `document` JSON payload (see `StoredDocument`) that stands in
/// for the join-based attribution our own hand-rolled query used to do.
const DOCUMENT_EMBEDDINGS_TABLE: &str = "document_embeddings";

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
pub async fn load_settings(pool: &PgPool) -> EmbeddingSettings {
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

/// Resolves the API key actually used for a live request. Mirrors
/// `infra::ai::resolve_api_key`'s env-var-wins-over-stored-key precedent, with
/// dedicated env vars since embeddings are configured independently of chat.
pub fn resolve_api_key(settings: &EmbeddingSettings) -> Option<String> {
    let env_var = match settings.provider {
        EmbeddingProviderKind::Voyage => "VOYAGE_API_KEY",
        EmbeddingProviderKind::OpenAi => "OPENAI_EMBEDDING_API_KEY",
    };
    std::env::var(env_var)
        .ok()
        .or_else(|| settings.api_key.clone())
}

async fn embed_via(
    model: impl RigEmbeddingModel,
    provider: &str,
    texts: Vec<String>,
) -> Result<Vec<Vec<f32>>, AppError> {
    let embeddings = model
        .embed_texts(texts)
        .await
        .map_err(|e| AppError::Ai(format!("{provider} embedding request failed: {e}")))?;
    Ok(embeddings
        .into_iter()
        .map(|e| e.vec.into_iter().map(|v| v as f32).collect())
        .collect())
}

pub struct RigEmbeddingProvider {
    settings: EmbeddingSettings,
}

impl RigEmbeddingProvider {
    pub fn new(settings: EmbeddingSettings) -> Self {
        Self { settings }
    }
}

impl EmbeddingProvider for RigEmbeddingProvider {
    async fn embed(&self, texts: Vec<String>) -> Result<Vec<Vec<f32>>, AppError> {
        let api_key = resolve_api_key(&self.settings).ok_or_else(|| {
            AppError::Ai("no API key configured for the active embedding provider".into())
        })?;

        match self.settings.provider {
            EmbeddingProviderKind::Voyage => {
                let client = voyageai::Client::builder()
                    .api_key(api_key)
                    .build()
                    .map_err(|e| AppError::Ai(format!("voyage client build failed: {e}")))?;
                let model =
                    client.embedding_model_with_ndims(self.settings.model.clone(), EMBEDDING_DIMS);
                embed_via(model, "voyage", texts).await
            }
            EmbeddingProviderKind::OpenAi => {
                let client = openai::Client::builder()
                    .api_key(api_key)
                    .build()
                    .map_err(|e| AppError::Ai(format!("openai client build failed: {e}")))?;
                let model =
                    client.embedding_model_with_ndims(self.settings.model.clone(), EMBEDDING_DIMS);
                embed_via(model, "openai", texts).await
            }
        }
    }
}

/// Runs the actual `top_n` search against a built `PostgresVectorStore`,
/// regardless of which provider's embedding model backs it — the model type
/// differs per provider (see `search_similar`'s two match arms), this is the
/// shared tail once one's been constructed. `model_name` filters to the
/// currently-configured model (see the `document_embeddings.model` column
/// comment in migration 0013) — mixing vectors from a since-changed provider
/// into one similarity search would compare incomparable spaces.
async fn search_via<M: RigEmbeddingModel>(
    model: M,
    pool: PgPool,
    query: &str,
    model_name: &str,
    limit: i64,
) -> Result<Vec<RetrievedChunk>, AppError> {
    let store = PostgresVectorStore::new(
        model,
        pool,
        Some(DOCUMENT_EMBEDDINGS_TABLE.to_owned()),
        PgVectorDistanceFunction::Cosine,
    );
    // Leading space on the key is a deliberate workaround, not a typo:
    // rig-postgres 0.40.0 builds its WHERE clause as `String::from("WHERE")
    // + &condition` with no space between them (confirmed in its own source,
    // rig-postgres-0.40.0/src/lib.rs:310), and `PgSearchFilter::eq` renders
    // its condition as `"{key} = $"` — so a plain `"model"` key produces the
    // literal SQL `WHEREmodel = $3`, a syntax error (confirmed live: "syntax
    // error at or near '='"). The leading space lands in the concatenated
    // condition and fixes it to `WHERE model = $3`. Revisit if a rig-postgres
    // release actually adds the missing space itself.
    let req = VectorSearchRequest::<PgSearchFilter>::builder()
        .query(query)
        .samples(limit.max(0) as u64)
        .filter(PgSearchFilter::eq(
            " model",
            serde_json::Value::String(model_name.to_owned()),
        ))
        .build();

    let rows = store
        .top_n::<StoredDocument>(req)
        .await
        .map_err(|e| AppError::Ai(format!("retrieval search failed: {e}")))?;

    Ok(rows.into_iter().map(|(_, _, doc)| doc.into()).collect())
}

/// Top `limit` chunks by similarity to `query`, restricted to the
/// currently-configured embedding model. Embeds `query` internally (via
/// `PostgresVectorStore`, using whichever provider's model is configured) —
/// callers pass the raw query text, not a pre-computed vector.
pub async fn search_similar(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    query: &str,
    limit: i64,
) -> Result<Vec<RetrievedChunk>, AppError> {
    let api_key = resolve_api_key(settings).ok_or_else(|| {
        AppError::Ai("no API key configured for the active embedding provider".into())
    })?;

    match settings.provider {
        EmbeddingProviderKind::Voyage => {
            let client = voyageai::Client::builder()
                .api_key(api_key)
                .build()
                .map_err(|e| AppError::Ai(format!("voyage client build failed: {e}")))?;
            let model = client.embedding_model_with_ndims(settings.model.clone(), EMBEDDING_DIMS);
            search_via(model, pool.clone(), query, &settings.model, limit).await
        }
        EmbeddingProviderKind::OpenAi => {
            let client = openai::Client::builder()
                .api_key(api_key)
                .build()
                .map_err(|e| AppError::Ai(format!("openai client build failed: {e}")))?;
            let model = client.embedding_model_with_ndims(settings.model.clone(), EMBEDDING_DIMS);
            search_via(model, pool.clone(), query, &settings.model, limit).await
        }
    }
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
