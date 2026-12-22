//! The owner's pending edit of a post that is already live (migration `working_copies`, docs/AGENT-PLAN.md §39).
//!
//! The live row is never touched here. A copy is closed, not deleted, when it is published or discarded, so the last pending
//! text can always be read back from the table.

use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::error::AppError;

/// What the copy holds: the parts of a post the owner edits while it is live. The slug, kind, status and series stay the live
/// post's until it is published.
#[derive(Debug, Clone, PartialEq, sqlx::FromRow)]
pub struct WorkingCopy {
    pub slug: String,
    /// The live post's version this copy was started from.
    pub base_version: String,
    pub title: String,
    pub summary: String,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub metadata: Value,
    pub source: String,
    pub updated_at: OffsetDateTime,
}

/// The fields a save of the copy carries.
pub struct CopyFields {
    pub title: String,
    pub summary: String,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub metadata: Value,
}

/// How a copy ended, as the table records it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Closed {
    Published,
    Discarded,
}

impl Closed {
    fn as_str(self) -> &'static str {
        match self {
            Self::Published => "published",
            Self::Discarded => "discarded",
        }
    }
}

/// The open copy of `slug`, if the owner has pending changes on it.
pub async fn open_copy(pool: &PgPool, slug: &str) -> Result<Option<WorkingCopy>, AppError> {
    Ok(sqlx::query_as(
        "select d.slug, w.base_version, w.title, w.summary, w.body_markdown, w.cover_image, w.metadata, w.source, w.updated_at
         from document_working_copies w join documents d on d.id = w.document_id
         where d.slug = $1 and w.closed_at is null",
    )
    .bind(slug)
    .fetch_optional(pool)
    .await?)
}

/// Saves the copy of `slug`. A copy that is already open keeps the version it was started from, because that is the live state
/// its text was written against; a new or closed one starts from `live_version`. `None` when there is no such document.
pub async fn save_copy(
    pool: &PgPool,
    slug: &str,
    live_version: &str,
    fields: &CopyFields,
    source: &str,
    run: Option<uuid::Uuid>,
) -> Result<Option<WorkingCopy>, AppError> {
    let written = sqlx::query(
        "insert into document_working_copies
             (document_id, base_version, title, summary, body_markdown, cover_image, metadata, source, run_id)
         select id, $2, $3, $4, $5, $6, $7, $8, $9 from documents where slug = $1
         on conflict (document_id) do update set
             base_version = case when document_working_copies.closed_at is null
                                 then document_working_copies.base_version else excluded.base_version end,
             title = excluded.title, summary = excluded.summary, body_markdown = excluded.body_markdown,
             cover_image = excluded.cover_image, metadata = excluded.metadata,
             source = excluded.source, run_id = excluded.run_id,
             updated_at = now(), closed_at = null, closed_how = null",
    )
    .bind(slug)
    .bind(live_version)
    .bind(&fields.title)
    .bind(&fields.summary)
    .bind(&fields.body_markdown)
    .bind(&fields.cover_image)
    .bind(&fields.metadata)
    .bind(source)
    .bind(run)
    .execute(pool)
    .await?;
    if written.rows_affected() == 0 {
        return Ok(None);
    }
    open_copy(pool, slug).await
}

/// Closes the open copy of `slug`; `false` when none was open.
pub async fn close_copy(pool: &PgPool, slug: &str, how: Closed) -> Result<bool, AppError> {
    Ok(sqlx::query(
        "update document_working_copies w set closed_at = now(), closed_how = $2
         from documents d where d.id = w.document_id and d.slug = $1 and w.closed_at is null",
    )
    .bind(slug)
    .bind(how.as_str())
    .execute(pool)
    .await?
    .rows_affected()
        > 0)
}
