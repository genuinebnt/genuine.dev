//! Persistence for `document_embeddings` (RAG Phase 3/4 — migration 0013).

use pgvector::Vector;
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;

/// One chunk of a document plus the vector it embedded to.
pub struct EmbeddingRow {
    pub chunk_text: String,
    pub embedding: Vec<f32>,
}

/// A chunk retrieved by similarity search, with enough of its source document
/// attached to attribute it in an AI prompt.
pub struct RetrievedChunk {
    pub chunk_text: String,
    pub document_title: String,
    pub document_slug: String,
}

/// Replaces every stored chunk for `document_id` with `rows` in one
/// transaction — always a full delete-then-insert, never a partial update,
/// so a document's embeddings never end up a mix of two different edits or
/// two different embedding models.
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

/// Top `limit` chunks by cosine similarity to `query_embedding`, restricted to
/// the currently-configured `model` — mixing vectors from a since-changed
/// embedding provider/model into one search would compare incomparable spaces.
pub async fn search_similar(
    pool: &PgPool,
    query_embedding: Vec<f32>,
    model: &str,
    limit: i64,
) -> Result<Vec<RetrievedChunk>, AppError> {
    let rows: Vec<(String, String, String)> = sqlx::query_as(
        "select e.chunk_text, d.title, d.slug \
         from document_embeddings e \
         join documents d on d.id = e.document_id \
         where e.model = $1 \
         order by e.embedding <=> $2 \
         limit $3",
    )
    .bind(model)
    .bind(Vector::from(query_embedding))
    .bind(limit)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(
            |(chunk_text, document_title, document_slug)| RetrievedChunk {
                chunk_text,
                document_title,
                document_slug,
            },
        )
        .collect())
}
