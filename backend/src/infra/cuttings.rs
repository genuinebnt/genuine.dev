//! What the owner cut from a document (migration `document_cuttings`, EditorRoom board section 3). A cutting is never deleted:
//! putting it back or pressing Delete marks it, so an undo can bring the same row back.

use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

#[derive(Debug, Clone, PartialEq, sqlx::FromRow)]
pub struct Cutting {
    pub id: Uuid,
    pub body_markdown: String,
    /// The heading it stood under; empty before the first heading.
    pub section: String,
    /// The words of the block it followed; empty when it opened the document.
    pub after_text: String,
    pub origin: Option<String>,
    pub created_at: OffsetDateTime,
}

/// A cutting as the editor sends it.
pub struct NewCutting {
    pub id: Uuid,
    pub body_markdown: String,
    pub section: String,
    pub after_text: String,
    pub origin: Option<String>,
}

/// The cuttings of `slug` that are still off the page, newest first.
pub async fn list(pool: &PgPool, slug: &str) -> Result<Vec<Cutting>, AppError> {
    Ok(sqlx::query_as(
        "select c.id, c.body_markdown, c.section, c.after_text, c.origin, c.created_at
         from document_cuttings c join documents d on d.id = c.document_id
         where d.slug = $1 and c.removed_at is null
         order by c.created_at desc, c.id",
    )
    .bind(slug)
    .fetch_all(pool)
    .await?)
}

/// Keeps a cutting. Sending one again brings it back to the list with the time it was first cut. `false` when there is no such
/// document, or when the id belongs to another one.
pub async fn keep(pool: &PgPool, slug: &str, cutting: &NewCutting) -> Result<bool, AppError> {
    Ok(sqlx::query(
        "insert into document_cuttings (id, document_id, body_markdown, section, after_text, origin)
         select $2, id, $3, $4, $5, $6 from documents where slug = $1
         on conflict (id) do update set removed_at = null
             where document_cuttings.document_id = excluded.document_id",
    )
    .bind(slug)
    .bind(cutting.id)
    .bind(&cutting.body_markdown)
    .bind(&cutting.section)
    .bind(&cutting.after_text)
    .bind(&cutting.origin)
    .execute(pool)
    .await?
    .rows_affected()
        > 0)
}

/// Takes a cutting off the list; `false` when it was not on it.
pub async fn remove(pool: &PgPool, slug: &str, id: Uuid) -> Result<bool, AppError> {
    Ok(sqlx::query(
        "update document_cuttings c set removed_at = now()
         from documents d where d.id = c.document_id and d.slug = $1 and c.id = $2 and c.removed_at is null",
    )
    .bind(slug)
    .bind(id)
    .execute(pool)
    .await?
    .rows_affected()
        > 0)
}
