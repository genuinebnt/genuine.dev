//! Persistence for `document_embeddings` (RAG Phase 3/4 — migration 0013).
//! Similarity *search* lives in `infra::ai::embeddings` instead (it needs a
//! provider-specific embedding model to embed the query, via `rig-postgres` —
//! this file stays plain `sqlx`, no `rig-core` dependency).

use pgvector::Vector;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::format_description::well_known::Rfc3339;
use uuid::Uuid;

use crate::domain::Document;
use crate::error::AppError;

/// One chunk of a document plus the vector it embedded to.
pub struct EmbeddingRow {
    pub chunk_text: String,
    pub embedding: Vec<f32>,
}

/// A chunk retrieved by similarity search, with enough of its source document
/// attached to attribute it in an AI prompt and let the model reason about
/// recency, series position, and whether it's even published yet.
pub struct RetrievedChunk {
    pub chunk_text: String,
    pub document_title: String,
    pub document_slug: String,
    pub document_kind: String,
    /// "draft" or "published" — surfaced explicitly so a chat/suggest answer
    /// never presents an unpublished draft's content as if it were live.
    pub document_status: String,
    pub published_at: Option<String>,
    pub tags: Vec<String>,
    pub series_name: Option<String>,
    pub series_part: Option<i64>,
    pub wiki_book: Option<String>,
}

/// The `document` column's shape — a self-contained retrieval payload stored
/// on every row. `rig-postgres`'s search reads `(id, document, embedding)`
/// with no join back to `documents`, so everything needed to attribute and
/// contextualize a retrieved chunk has to live here instead of being looked
/// up at query time.
#[derive(Serialize, Deserialize)]
pub struct StoredDocument {
    pub chunk_text: String,
    pub title: String,
    pub slug: String,
    // Everything below is new as of ADR-027's context-enrichment follow-up —
    // `#[serde(default)]` so rows embedded before this change (which only
    // ever wrote chunk_text/title/slug) still deserialize instead of hard
    // failing a whole retrieval call over one stale row.
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub published_at: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub series_name: Option<String>,
    #[serde(default)]
    pub series_part: Option<i64>,
    #[serde(default)]
    pub wiki_book: Option<String>,
}

impl From<StoredDocument> for RetrievedChunk {
    fn from(doc: StoredDocument) -> Self {
        RetrievedChunk {
            chunk_text: doc.chunk_text,
            document_title: doc.title,
            document_slug: doc.slug,
            document_kind: doc.kind,
            document_status: doc.status,
            published_at: doc.published_at,
            tags: doc.tags,
            series_name: doc.series_name,
            series_part: doc.series_part,
            wiki_book: doc.wiki_book,
        }
    }
}

/// Shared with `infra::ai::tools` — same `metadata.tags` shape, one place
/// that knows how to read it.
pub(crate) fn extract_tags(metadata: &serde_json::Value) -> Vec<String> {
    metadata
        .get("tags")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(str::to_owned))
                .collect()
        })
        .unwrap_or_default()
}

fn extract_series(metadata: &serde_json::Value) -> (Option<String>, Option<i64>) {
    let series = metadata.get("series");
    let name = series
        .and_then(|s| s.get("name"))
        .and_then(|v| v.as_str())
        .map(str::to_owned);
    let part = series.and_then(|s| s.get("part")).and_then(|v| v.as_i64());
    (name, part)
}

fn extract_wiki_book(metadata: &serde_json::Value) -> Option<String> {
    metadata
        .get("wiki")
        .and_then(|w| w.get("book"))
        .and_then(|v| v.as_str())
        .map(str::to_owned)
}

/// Builds the per-chunk `document` payload from a `Document`'s own fields —
/// same values for every chunk of one document, so this is computed once per
/// `replace_embeddings` call and cloned per row.
fn stored_document_template(doc: &Document, chunk_text: String) -> StoredDocument {
    let (series_name, series_part) = extract_series(&doc.metadata);
    StoredDocument {
        chunk_text,
        title: doc.title.clone(),
        slug: doc.slug.clone(),
        kind: doc.kind.as_str().to_owned(),
        status: doc.status.as_str().to_owned(),
        published_at: doc.published_at.and_then(|t| t.format(&Rfc3339).ok()),
        tags: extract_tags(&doc.metadata),
        series_name,
        series_part,
        wiki_book: extract_wiki_book(&doc.metadata),
    }
}

/// Replaces every stored chunk for `doc.id` with `rows` in one transaction —
/// always a full delete-then-insert, never a partial update, so a document's
/// embeddings never end up a mix of two different edits or two different
/// embedding models. Every row's `document` payload is stamped from `doc`'s
/// *current* fields (title, tags, series position, status, …) — always
/// fresh, since every save re-embeds unconditionally.
pub async fn replace_embeddings(
    pool: &PgPool,
    doc: &Document,
    model: &str,
    rows: Vec<EmbeddingRow>,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;

    sqlx::query("delete from document_embeddings where document_id = $1")
        .bind(doc.id)
        .execute(&mut *tx)
        .await?;

    for (index, row) in rows.into_iter().enumerate() {
        let document = stored_document_template(doc, row.chunk_text.clone());
        let document_json = serde_json::to_value(&document)
            .map_err(|e| AppError::Db(sqlx::Error::Encode(Box::new(e))))?;
        sqlx::query(
            "insert into document_embeddings \
             (id, document_id, chunk_index, chunk_text, document, embedding, model) \
             values ($1, $2, $3, $4, $5, $6, $7)",
        )
        .bind(Uuid::now_v7())
        .bind(doc.id)
        .bind(i32::try_from(index).unwrap_or(i32::MAX))
        .bind(&row.chunk_text)
        .bind(document_json)
        .bind(Vector::from(row.embedding))
        .bind(model)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(())
}
