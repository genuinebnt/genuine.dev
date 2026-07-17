//! Orchestrates chunking + embedding + storage for one document (RAG Phase 3).

use sqlx::PgPool;
use uuid::Uuid;

use super::chunking::chunk_markdown;
use super::embeddings::RigEmbeddingProvider;
use crate::app::ports::EmbeddingProvider;
use crate::domain::EmbeddingSettings;
use crate::error::AppError;
use crate::infra::embeddings_repo::{self, EmbeddingRow};

/// Re-chunks and re-embeds `body_markdown`, replacing every previously stored
/// chunk for `document_id`. A no-API-key `EmbeddingSettings` (the
/// zero-config default) is treated as "retrieval not set up yet", not an
/// error — callers that don't want that distinction can match on the error
/// themselves, but the common caller (the save hook) just logs and moves on
/// either way.
pub async fn reembed_document(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    document_id: Uuid,
    body_markdown: &str,
) -> Result<(), AppError> {
    let chunks = chunk_markdown(body_markdown);
    if chunks.is_empty() {
        return embeddings_repo::replace_embeddings(pool, document_id, &settings.model, Vec::new())
            .await;
    }

    let provider = RigEmbeddingProvider::new(settings.clone());
    let vectors = provider.embed(chunks.clone()).await?;

    let rows = chunks
        .into_iter()
        .zip(vectors)
        .map(|(chunk_text, embedding)| EmbeddingRow {
            chunk_text,
            embedding,
        })
        .collect();

    embeddings_repo::replace_embeddings(pool, document_id, &settings.model, rows).await
}
