//! Orchestrates chunking + embedding + storage for documents (RAG Phase 3).

use std::collections::HashMap;

use sqlx::PgPool;

use super::chunking::chunk_markdown;
use super::embeddings::{RigEmbeddingProvider, rate_limit_pause, reindex_batch_size};
use crate::app::ports::{AiUsage, Embedded, EmbeddingProvider};
use crate::domain::{Document, EmbeddingSettings};
use crate::error::AppError;
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::embeddings_repo::{self, EmbeddingRow};

/// Brings one document's stored chunks up to date with what it says now, and tells why when it could not.
///
/// Which document a chunk belongs to is all a row stores of it: title, tags and series are read from the document when it
/// is searched, so a save that changes only those sends nothing.
pub async fn reembed_document(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    doc: &Document,
) -> Result<(), AppError> {
    let documents = std::slice::from_ref(doc);
    let outcome = reembed_all(pool, settings, documents, Stored::Reuse, |_| true).await;
    if outcome.chunks > 0 {
        let label = format!("embed · {}", doc.title);
        ai_usage::record(pool, CallKind::Embeddings, &label, &outcome.usage).await;
    }
    match outcome.problem {
        Some(problem) => Err(AppError::Ai(problem)),
        None => Ok(()),
    }
}

/// What becomes of a chunk that is stored already, word for word, under the model in use.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stored {
    /// Its vector is kept: the same words give the same vector, so asking again buys nothing.
    Reuse,
    /// It is asked for again, for the owner who wants the whole index built anew.
    Replace,
}

/// A document, its chunks as they are now, and the vectors known for them.
struct Page<'a> {
    doc: &'a Document,
    chunks: Vec<String>,
    vectors: HashMap<String, Vec<f32>>,
}

/// A batch that ran into a limit for the minute is asked for again this many times before the run counts as failed.
const RATE_LIMIT_RETRIES: usize = 4;
/// Documents written back together at most, so a run over pages with nothing new does not hold all their vectors at once.
const MOST_PAGES_IN_A_GROUP: usize = 20;

/// How a run ended.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct ReindexOutcome {
    pub done: usize,
    pub failed: usize,
    /// Chunks sent to the provider; the ones stored already are not among them.
    pub chunks: usize,
    pub usage: AiUsage,
    /// What went wrong last, in the provider's words.
    pub problem: Option<String>,
}

/// [`embed_pages`] with the provider and model of `settings`.
pub async fn reembed_all(
    pool: &PgPool,
    settings: &EmbeddingSettings,
    documents: &[Document],
    stored: Stored,
    on_group: impl FnMut(&ReindexOutcome) -> bool,
) -> ReindexOutcome {
    let target = Target {
        pool,
        provider: &RigEmbeddingProvider::new(settings.clone()),
        model: &settings.model,
        batch_size: reindex_batch_size(settings),
    };
    embed_pages(&target, documents, stored, on_group).await
}

/// Where vectors come from and go to.
pub struct Target<'a, P> {
    pub pool: &'a PgPool,
    pub provider: &'a P,
    pub model: &'a str,
    /// The most chunks in one call.
    pub batch_size: usize,
}

/// Embeds what `documents` say now, batching provider calls **across** documents: they are taken in groups whose missing
/// chunks fill about one batch, embedded together, then written back one by one. `on_group` hears the running totals after
/// each group, and returning `false` from it stops the run there, so a paused run keeps every group it finished. A provider
/// that refuses for longer than a minute ends the run: the groups after it would only be refused too.
pub async fn embed_pages<P: EmbeddingProvider>(
    target: &Target<'_, P>,
    documents: &[Document],
    stored: Stored,
    mut on_group: impl FnMut(&ReindexOutcome) -> bool,
) -> ReindexOutcome {
    let mut outcome = ReindexOutcome::default();
    let mut group: Vec<Page<'_>> = Vec::new();
    let mut missing: Vec<String> = Vec::new();

    for (index, doc) in documents.iter().enumerate() {
        let chunks = chunk_markdown(&doc.body_markdown);
        let vectors = match stored {
            Stored::Reuse => known_vectors(target, doc).await,
            Stored::Replace => HashMap::new(),
        };
        for chunk in &chunks {
            if !vectors.contains_key(chunk) && !missing.contains(chunk) {
                missing.push(chunk.clone());
            }
        }
        group.push(Page {
            doc,
            chunks,
            vectors,
        });
        let last = index + 1 == documents.len();
        if missing.len() < target.batch_size && group.len() < MOST_PAGES_IN_A_GROUP && !last {
            continue;
        }
        let pages = std::mem::take(&mut group);
        let wanted = std::mem::take(&mut missing);
        let goes_on = embed_group(target, pages, wanted, &mut outcome).await;
        if !goes_on {
            let left = documents.len() - outcome.done;
            outcome.failed += left;
            outcome.done += left;
        }
        if !on_group(&outcome) || !goes_on {
            break;
        }
    }
    outcome
}

/// The vectors stored for `doc` under the model in use. A failed read costs asking for them again, nothing else.
async fn known_vectors<P>(target: &Target<'_, P>, doc: &Document) -> HashMap<String, Vec<f32>> {
    embeddings_repo::stored_vectors(target.pool, doc.id, target.model)
        .await
        .unwrap_or_else(|error| {
            tracing::warn!(document_id = %doc.id, %error, "the stored embeddings could not be read");
            HashMap::new()
        })
}

/// One provider call for `texts`, waiting out a limit for the minute (a free key has one) instead of failing every page
/// in the group.
async fn embed_batch<P: EmbeddingProvider>(
    provider: &P,
    texts: &[String],
) -> Result<Embedded, AppError> {
    let mut retries = 0;
    loop {
        match provider.embed(texts.to_vec()).await {
            Err(err) if retries < RATE_LIMIT_RETRIES => match rate_limit_pause(&err) {
                Some(pause) => {
                    tracing::info!(?pause, "embedding: rate limited, waiting");
                    retries += 1;
                    tokio::time::sleep(pause).await;
                }
                None => return Err(err),
            },
            other => return other,
        }
    }
}

/// Embeds `missing` and writes the group's pages back. `false` when the provider refused, so the run should end.
async fn embed_group<P: EmbeddingProvider>(
    target: &Target<'_, P>,
    pages: Vec<Page<'_>>,
    missing: Vec<String>,
    outcome: &mut ReindexOutcome,
) -> bool {
    let mut new: HashMap<String, Vec<f32>> = HashMap::new();
    for batch in missing.chunks(target.batch_size) {
        match embed_batch(target.provider, batch).await {
            Ok(embedded) => {
                add_usage(&mut outcome.usage, &embedded.usage);
                outcome.chunks += batch.len();
                new.extend(batch.iter().cloned().zip(embedded.vectors));
            }
            Err(error) => {
                tracing::warn!(%error, "an embedding call failed");
                outcome.failed += pages.len();
                outcome.done += pages.len();
                outcome.problem = Some(error.to_string());
                return false;
            }
        }
    }

    for page in pages {
        let rows = page
            .chunks
            .into_iter()
            .filter_map(|chunk_text| {
                let vector = page
                    .vectors
                    .get(&chunk_text)
                    .or_else(|| new.get(&chunk_text));
                vector.cloned().map(|embedding| EmbeddingRow {
                    chunk_text,
                    embedding,
                })
            })
            .collect();
        let doc = page.doc;
        if let Err(error) = embeddings_repo::replace_embeddings(
            target.pool,
            doc.id,
            doc.updated_at,
            target.model,
            rows,
        )
        .await
        {
            tracing::warn!(document_id = %doc.id, %error, "embeddings could not be stored");
            outcome.failed += 1;
            outcome.problem = Some(error.to_string());
        }
        outcome.done += 1;
    }
    true
}

fn add_usage(total: &mut AiUsage, call: &AiUsage) {
    total.input_tokens += call.input_tokens;
    total.output_tokens += call.output_tokens;
    total.cost_usd = match (total.cost_usd, call.cost_usd) {
        (None, None) => None,
        (a, b) => Some(a.unwrap_or(0.0) + b.unwrap_or(0.0)),
    };
}
