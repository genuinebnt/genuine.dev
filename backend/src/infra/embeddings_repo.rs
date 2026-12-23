//! Persistence and similarity search for `document_embeddings` (RAG, migration 0013).
//! Plain `sqlx` + pgvector: turning query text into a vector is the embedding
//! provider's job (`infra::ai::embeddings`); finding its nearest chunks is a query.

use std::collections::{HashMap, HashSet};

use pgvector::Vector;
use sqlx::PgPool;
use sqlx::types::time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use uuid::Uuid;

use crate::cpu;
use crate::error::AppError;
use crate::infra::ai::chunking::chunk_markdown;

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
    pub series_part: Option<i32>,
    pub wiki_book: Option<String>,
}

#[derive(sqlx::FromRow)]
struct NearestChunkRow {
    chunk_text: String,
    title: String,
    slug: String,
    kind: String,
    status: String,
    published_at: Option<OffsetDateTime>,
    metadata: serde_json::Value,
    series_name: Option<String>,
    series_part: Option<i32>,
}

impl From<NearestChunkRow> for RetrievedChunk {
    fn from(row: NearestChunkRow) -> Self {
        RetrievedChunk {
            chunk_text: row.chunk_text,
            document_title: row.title,
            document_slug: row.slug,
            document_kind: row.kind,
            document_status: row.status,
            published_at: row.published_at.and_then(|t| t.format(&Rfc3339).ok()),
            tags: extract_tags(&row.metadata),
            series_name: row.series_name,
            series_part: row.series_part,
            wiki_book: extract_wiki_book(&row.metadata),
        }
    }
}

/// Which documents a similarity search may read. The scope is part of the query, never a filter on its
/// results: a draft that is cut after retrieval has already taken a place among the nearest chunks.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Scope {
    /// Only what a reader can open; the scope of every public surface.
    PublishedOnly,
    /// Drafts and scheduled posts too, for the owner's own tools.
    EveryDocument,
}

/// The `limit` chunks nearest to `query` by cosine distance, among rows embedded
/// with `model` only: vectors from a since-changed provider live in a different
/// space, so comparing across models would rank noise.
///
/// The scan is exact, not through the HNSW index: an index scan applies the scope and model filters after it, so it can
/// return fewer rows than asked, or none, when many of the nearest chunks are private (docs/AGENT-PLAN.md §8.5, numbers in
/// docs/perf/retrieval-b4.md).
///
/// For readers, a chunk that is no longer part of its page is left out: a page is re-embedded after it is saved, not with
/// it, so a failed or slow embedding can leave the text of an earlier draft under a page that is now public.
pub async fn nearest_chunks(
    pool: &PgPool,
    query: Vec<f32>,
    model: &str,
    limit: i64,
    scope: Scope,
) -> Result<Vec<RetrievedChunk>, AppError> {
    let rows: Vec<NearestChunkRow> = sqlx::query_as(
        "select e.chunk_text, d.title, d.slug, d.kind, d.status, d.published_at, d.metadata, \
           s.name as series_name, d.series_part \
         from document_embeddings e \
         join documents d on d.id = e.document_id \
         left join series s on s.id = d.series_id \
         where e.model = $1 and ($4 or d.status = 'published') \
         order by (e.embedding <=> $2) + 0 \
         limit $3",
    )
    .bind(model)
    .bind(Vector::from(query))
    .bind(limit.max(0))
    .bind(scope == Scope::EveryDocument)
    .fetch_all(pool)
    .await?;
    let chunks: Vec<RetrievedChunk> = rows.into_iter().map(RetrievedChunk::from).collect();
    match scope {
        Scope::PublishedOnly => still_published(pool, chunks).await,
        Scope::EveryDocument => Ok(chunks),
    }
}

/// Of `chunks`, those whose text is still a chunk of the published page they came from.
async fn still_published(
    pool: &PgPool,
    chunks: Vec<RetrievedChunk>,
) -> Result<Vec<RetrievedChunk>, AppError> {
    let slugs: Vec<&str> = chunks.iter().map(|c| c.document_slug.as_str()).collect();
    let pages: Vec<(String, String)> = sqlx::query_as(
        "select slug, body_markdown from documents where slug = any($1) and status = 'published'",
    )
    .bind(slugs)
    .fetch_all(pool)
    .await?;
    let current: HashMap<String, HashSet<String>> = cpu::in_place(|| {
        pages
            .into_iter()
            .map(|(slug, body)| {
                let chunks = chunk_markdown(&body);
                (slug, chunks.iter().map(|c| c.trim().to_owned()).collect())
            })
            .collect()
    });
    Ok(chunks
        .into_iter()
        .filter(|chunk| {
            current
                .get(&chunk.document_slug)
                .is_some_and(|texts| texts.contains(chunk.chunk_text.trim()))
        })
        .collect())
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

fn extract_wiki_book(metadata: &serde_json::Value) -> Option<String> {
    metadata
        .get("wiki")
        .and_then(|w| w.get("book"))
        .and_then(|v| v.as_str())
        .map(str::to_owned)
}

/// Replaces every stored chunk for `document_id` with `rows` in one transaction —
/// always a full delete-then-insert, never a partial update, so a document's
/// embeddings never end up a mix of two different edits or two different
/// embedding models.
pub async fn replace_embeddings(
    pool: &PgPool,
    document_id: Uuid,
    model: &str,
    rows: Vec<EmbeddingRow>,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;

    sqlx::query("delete from document_embeddings where document_id = $1")
        .bind(document_id)
        .execute(&mut *tx)
        .await?;

    for (index, row) in rows.into_iter().enumerate() {
        sqlx::query(
            "insert into document_embeddings \
             (id, document_id, chunk_index, chunk_text, embedding, model) \
             values ($1, $2, $3, $4, $5, $6)",
        )
        .bind(Uuid::now_v7())
        .bind(document_id)
        .bind(i32::try_from(index).unwrap_or(i32::MAX))
        .bind(&row.chunk_text)
        .bind(Vector::from(row.embedding))
        .bind(model)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(())
}

/// Documents whose stored chunks are missing, from another model, or older than
/// the document's last edit: what "Reindex changed only" re-embeds.
pub async fn stale_document_ids(pool: &PgPool, model: &str) -> Result<Vec<Uuid>, AppError> {
    Ok(sqlx::query_scalar(
        "select d.id from documents d \
         where not exists ( \
             select 1 from document_embeddings e \
             where e.document_id = d.id and e.model = $1 and e.created_at >= d.updated_at)",
    )
    .bind(model)
    .fetch_all(pool)
    .await?)
}

/// How much of the corpus is indexed under `model`: pages with chunks, and chunks.
pub async fn index_counts(pool: &PgPool, model: &str) -> Result<(i64, i64), AppError> {
    Ok(sqlx::query_as(
        "select count(distinct document_id), count(*) from document_embeddings where model = $1",
    )
    .bind(model)
    .fetch_one(pool)
    .await?)
}
