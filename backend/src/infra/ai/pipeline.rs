//! Orchestrates chunking + embedding + storage for one document (RAG Phase 3).

use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex as StdMutex};

use sqlx::PgPool;
use tokio::sync::Mutex as AsyncMutex;
use uuid::Uuid;

use super::chunking::chunk_markdown;
use super::embeddings::RigEmbeddingProvider;
use crate::app::ports::EmbeddingProvider;
use crate::domain::EmbeddingSettings;
use crate::error::AppError;
use crate::infra::embeddings_repo::{self, EmbeddingRow};

/// The save hook fires `reembed_document` fire-and-forget on every save, and
/// the embedding call it makes is a network round trip of unpredictable
/// latency — two saves of the same document in quick succession (e.g. an
/// autosave immediately followed by an explicit save) can run their embed
/// calls concurrently and finish out of order, so the *older* save's
/// slower-to-return embed response could win the final `replace_embeddings`
/// write and leave stale chunks in place of the newer content. Serializing
/// per document (not globally — unrelated documents must not block each
/// other) makes the second call wait for the first's write to fully commit,
/// so the final state always reflects whichever call was serialized last,
/// matching save order rather than network-latency order.
static DOCUMENT_LOCKS: LazyLock<StdMutex<HashMap<Uuid, Arc<AsyncMutex<()>>>>> =
    LazyLock::new(|| StdMutex::new(HashMap::new()));

fn document_lock(document_id: Uuid) -> Arc<AsyncMutex<()>> {
    let mut locks = DOCUMENT_LOCKS.lock().expect("lock map poisoned");
    locks
        .entry(document_id)
        .or_insert_with(|| Arc::new(AsyncMutex::new(())))
        .clone()
}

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
    let lock = document_lock(document_id);
    let _guard = lock.lock().await;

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
