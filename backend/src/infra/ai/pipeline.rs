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
///
/// Takes `title`/`slug` because each stored row carries a self-contained
/// `document` JSON payload for retrieval attribution — `rig-postgres`'s
/// search reads `(id, document, embedding)` with no join back to
/// `documents`, so title/slug have to be denormalized onto the row itself.
/// Every save re-embeds unconditionally, so this stays fresh for free on the
/// next edit even if only the title changed.
pub async fn reembed_document(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    document_id: Uuid,
    title: &str,
    slug: &str,
    body_markdown: &str,
) -> Result<(), AppError> {
    let lock = document_lock(document_id);
    let _guard = lock.lock().await;

    let chunks = chunk_markdown(body_markdown);
    if chunks.is_empty() {
        return embeddings_repo::replace_embeddings(
            pool,
            document_id,
            title,
            slug,
            &settings.model,
            Vec::new(),
        )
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

    embeddings_repo::replace_embeddings(pool, document_id, title, slug, &settings.model, rows).await
}

/// One document queued for a reindex pass.
pub struct ReembedInput {
    pub id: Uuid,
    pub title: String,
    pub slug: String,
    pub body_markdown: String,
}

/// Chunks that came from a specific document, tracked through a batched embed
/// call so the resulting vectors can be routed back to the right document.
struct PendingChunk {
    document_id: Uuid,
    text: String,
}

/// How many chunks go into one embedding-provider call during a reindex.
/// Bounds request size (some providers cap batch length/payload size)
/// without giving up the benefit of batching at all.
const REINDEX_BATCH_SIZE: usize = 100;

/// Re-embeds every document in `documents`, batching the embedding-provider
/// calls **across** documents rather than making one call per document like
/// [`reembed_document`] — `reindex` runs over the whole corpus at once, and
/// one HTTP round trip per document adds up fast as the corpus grows. Chunks
/// from every document are pooled and embedded in fixed-size batches, then
/// routed back and written per document (still through the same
/// per-document lock as `reembed_document`, so a concurrent save-triggered
/// re-embed can't race a document a reindex is also touching). Returns the
/// number of documents that failed.
pub async fn reembed_all(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    documents: &[ReembedInput],
) -> usize {
    let mut pending = Vec::new();
    for doc in documents {
        for text in chunk_markdown(&doc.body_markdown) {
            pending.push(PendingChunk {
                document_id: doc.id,
                text,
            });
        }
    }

    let provider = RigEmbeddingProvider::new(settings.clone());
    let mut rows_by_document: HashMap<Uuid, Vec<EmbeddingRow>> = HashMap::new();
    let mut failed_documents: std::collections::HashSet<Uuid> = std::collections::HashSet::new();

    for batch in pending.chunks(REINDEX_BATCH_SIZE) {
        let texts: Vec<String> = batch.iter().map(|c| c.text.clone()).collect();
        match provider.embed(texts).await {
            Ok(vectors) => {
                for (chunk, embedding) in batch.iter().zip(vectors) {
                    rows_by_document
                        .entry(chunk.document_id)
                        .or_default()
                        .push(EmbeddingRow {
                            chunk_text: chunk.text.clone(),
                            embedding,
                        });
                }
            }
            Err(err) => {
                tracing::warn!(error = %err, "reindex: batch embedding call failed");
                failed_documents.extend(batch.iter().map(|c| c.document_id));
            }
        }
    }

    let mut failed = 0;
    for doc in documents {
        if failed_documents.contains(&doc.id) {
            failed += 1;
            continue;
        }
        let rows = rows_by_document.remove(&doc.id).unwrap_or_default();
        let lock = document_lock(doc.id);
        let _guard = lock.lock().await;
        if let Err(err) = embeddings_repo::replace_embeddings(
            pool,
            doc.id,
            &doc.title,
            &doc.slug,
            &settings.model,
            rows,
        )
        .await
        {
            tracing::warn!(document_id = %doc.id, error = %err, "reindex: failed to store embeddings");
            failed += 1;
        }
    }
    failed
}
