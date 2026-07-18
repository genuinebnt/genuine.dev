//! Persistence for `document_embeddings` (RAG Phase 3/4 — migration 0013).
//! Similarity *search* lives in `infra::ai::embeddings` instead (it needs a
//! provider-specific embedding model to embed the query, via `rig-postgres` —
//! this file stays plain `sqlx`, no `rig-core` dependency).

use pgvector::Vector;
use serde::{Deserialize, Serialize};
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

/// The `document` column's shape — a self-contained retrieval payload stored
/// on every row. `rig-postgres`'s search reads `(id, document, embedding)`
/// with no join back to `documents`, so title/slug (needed to attribute a
/// retrieved chunk to its source post) have to live here instead of being
/// looked up at query time.
#[derive(Serialize, Deserialize)]
pub struct StoredDocument {
    pub chunk_text: String,
    pub title: String,
    pub slug: String,
}

impl From<StoredDocument> for RetrievedChunk {
    fn from(doc: StoredDocument) -> Self {
        RetrievedChunk {
            chunk_text: doc.chunk_text,
            document_title: doc.title,
            document_slug: doc.slug,
        }
    }
}

/// Replaces every stored chunk for `document_id` with `rows` in one
/// transaction — always a full delete-then-insert, never a partial update,
/// so a document's embeddings never end up a mix of two different edits or
/// two different embedding models. `title`/`slug` are stamped onto every
/// row's `document` payload (see `StoredDocument`) — always the document's
/// current values, since every save re-embeds unconditionally.
pub async fn replace_embeddings(
    pool: &PgPool,
    document_id: Uuid,
    title: &str,
    slug: &str,
    model: &str,
    rows: Vec<EmbeddingRow>,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;

    sqlx::query("delete from document_embeddings where document_id = $1")
        .bind(document_id)
        .execute(&mut *tx)
        .await?;

    for (index, row) in rows.into_iter().enumerate() {
        let document = StoredDocument {
            chunk_text: row.chunk_text.clone(),
            title: title.to_owned(),
            slug: slug.to_owned(),
        };
        let document_json = serde_json::to_value(&document)
            .map_err(|e| AppError::Db(sqlx::Error::Encode(Box::new(e))))?;
        sqlx::query(
            "insert into document_embeddings \
             (id, document_id, chunk_index, chunk_text, document, embedding, model) \
             values ($1, $2, $3, $4, $5, $6, $7)",
        )
        .bind(Uuid::now_v7())
        .bind(document_id)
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
