//! Orchestrates chunking + embedding + storage for one document (RAG Phase 3).

use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex as StdMutex};

use sqlx::PgPool;
use tokio::sync::Mutex as AsyncMutex;
use uuid::Uuid;

use super::chunking::chunk_markdown;
use super::embeddings::{RigEmbeddingProvider, rate_limit_pause, reindex_batch_size};
use crate::app::ports::{AiUsage, EmbeddingProvider};
use crate::domain::{Document, EmbeddingSettings};
use crate::error::AppError;
use crate::infra::ai_usage::{self, CallKind};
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

/// Re-chunks and re-embeds `doc.body_markdown`, replacing every previously
/// stored chunk for `doc.id`. A no-API-key `EmbeddingSettings` (the
/// zero-config default) is treated as "retrieval not set up yet", not an
/// error — callers that don't want that distinction can match on the error
/// themselves, but the common caller (the save hook) just logs and moves on
/// either way.
///
/// Takes the whole `Document`, not just its body: each stored row carries a
/// self-contained `document` JSON payload for retrieval attribution and
/// context (title, tags, series position, status, …) — `rig-postgres`'s
/// search reads `(id, document, embedding)` with no join back to
/// `documents`, so all of that has to be denormalized onto the row itself.
/// Every save re-embeds unconditionally, so this stays fresh for free on the
/// next edit even if only metadata changed.
pub async fn reembed_document(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    doc: &Document,
) -> Result<(), AppError> {
    let lock = document_lock(doc.id);
    let _guard = lock.lock().await;

    let chunks = chunk_markdown(&doc.body_markdown);
    if chunks.is_empty() {
        return embeddings_repo::replace_embeddings(pool, doc.id, &settings.model, Vec::new())
            .await;
    }

    let provider = RigEmbeddingProvider::new(settings.clone());
    let pending: Vec<PendingChunk> = chunks
        .iter()
        .map(|text| PendingChunk {
            document_id: doc.id,
            text: text.clone(),
        })
        .collect();
    let mut vectors = Vec::with_capacity(chunks.len());
    let mut usage = AiUsage::default();
    for batch in pending.chunks(reindex_batch_size(settings)) {
        let embedded = embed_batch(&provider, batch).await?;
        add_usage(&mut usage, &embedded.usage);
        vectors.extend(embedded.vectors);
    }
    ai_usage::record(
        pool,
        CallKind::Embeddings,
        &format!("embed · {}", doc.title),
        &usage,
    )
    .await;

    let rows = chunks
        .into_iter()
        .zip(vectors)
        .map(|(chunk_text, embedding)| EmbeddingRow {
            chunk_text,
            embedding,
        })
        .collect();

    embeddings_repo::replace_embeddings(pool, doc.id, &settings.model, rows).await
}

/// Chunks that came from a specific document, tracked through a batched embed
/// call so the resulting vectors can be routed back to the right document.
struct PendingChunk {
    document_id: Uuid,
    text: String,
}

/// A rate-limited batch is asked for again this many times before the group counts as failed.
const REINDEX_RATE_LIMIT_RETRIES: usize = 4;

/// How a reindex run ended.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct ReindexOutcome {
    pub done: usize,
    pub failed: usize,
    pub chunks: usize,
    pub usage: AiUsage,
}

/// Re-embeds `documents`, batching provider calls **across** documents rather than
/// one call per document like [`reembed_document`]: documents are taken in groups
/// whose chunks fill about one batch, embedded together, then written back per
/// document under the same per-document lock a save uses. `on_group` hears the
/// running totals after each group, and returning `false` from it stops the run
/// there, so a paused reindex keeps every group it finished.
pub async fn reembed_all(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    documents: &[Document],
    mut on_group: impl FnMut(&ReindexOutcome) -> bool,
) -> ReindexOutcome {
    let provider = RigEmbeddingProvider::new(settings.clone());
    let batch_size = reindex_batch_size(settings);
    let mut outcome = ReindexOutcome::default();
    let mut group: Vec<&Document> = Vec::new();
    let mut pending: Vec<PendingChunk> = Vec::new();

    for (index, doc) in documents.iter().enumerate() {
        pending.extend(
            chunk_markdown(&doc.body_markdown)
                .into_iter()
                .map(|text| PendingChunk {
                    document_id: doc.id,
                    text,
                }),
        );
        group.push(doc);
        let last = index + 1 == documents.len();
        if pending.len() < batch_size && !last {
            continue;
        }
        embed_group(pool, settings, &provider, &group, &pending, &mut outcome).await;
        group.clear();
        pending.clear();
        if !on_group(&outcome) {
            break;
        }
    }
    outcome
}

/// One provider call for `batch`, waiting out a per-minute rate limit (a free key has one)
/// instead of failing every page in the group.
async fn embed_batch(
    provider: &RigEmbeddingProvider,
    batch: &[PendingChunk],
) -> Result<crate::app::ports::Embedded, AppError> {
    let mut retries = 0;
    loop {
        let texts: Vec<String> = batch.iter().map(|c| c.text.clone()).collect();
        match provider.embed(texts).await {
            Err(err) if retries < REINDEX_RATE_LIMIT_RETRIES => match rate_limit_pause(&err) {
                Some(pause) => {
                    tracing::info!(?pause, "reindex: rate limited, waiting");
                    retries += 1;
                    tokio::time::sleep(pause).await;
                }
                None => return Err(err),
            },
            other => return other,
        }
    }
}

async fn embed_group(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    provider: &RigEmbeddingProvider,
    group: &[&Document],
    pending: &[PendingChunk],
    outcome: &mut ReindexOutcome,
) {
    let mut rows_by_document: HashMap<Uuid, Vec<EmbeddingRow>> = HashMap::new();
    for batch in pending.chunks(reindex_batch_size(settings)) {
        match embed_batch(provider, batch).await {
            Ok(embedded) => {
                add_usage(&mut outcome.usage, &embedded.usage);
                outcome.chunks += batch.len();
                for (chunk, embedding) in batch.iter().zip(embedded.vectors) {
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
                outcome.failed += group.len();
                outcome.done += group.len();
                return;
            }
        }
    }

    for doc in group {
        let rows = rows_by_document.remove(&doc.id).unwrap_or_default();
        let lock = document_lock(doc.id);
        let _guard = lock.lock().await;
        if let Err(err) =
            embeddings_repo::replace_embeddings(pool, doc.id, &settings.model, rows).await
        {
            tracing::warn!(document_id = %doc.id, error = %err, "reindex: failed to store embeddings");
            outcome.failed += 1;
        }
        outcome.done += 1;
    }
}

fn add_usage(total: &mut AiUsage, call: &AiUsage) {
    total.input_tokens += call.input_tokens;
    total.output_tokens += call.output_tokens;
    total.cost_usd = match (total.cost_usd, call.cost_usd) {
        (None, None) => None,
        (a, b) => Some(a.unwrap_or(0.0) + b.unwrap_or(0.0)),
    };
}
