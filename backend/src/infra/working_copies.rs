//! The owner's pending edit of a post that is already live (migration `working_copies`, docs/AGENT-PLAN.md §39).
//!
//! The live row is never touched here. A copy is closed, not deleted, when it is published or discarded, so the last pending
//! text can always be read back from the table.

use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::domain::DocumentVersion;
use crate::error::AppError;

/// What the copy holds: the parts of a post the owner edits while it is live. The slug, kind, status and series stay the live
/// post's until it is published.
#[derive(Debug, Clone, PartialEq, sqlx::FromRow)]
pub struct WorkingCopy {
    pub slug: String,
    /// The live post's version the copy's text was written against.
    pub base_version: String,
    pub title: String,
    pub summary: String,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub metadata: Value,
    pub source: String,
    /// The editor that wrote it last.
    pub writer: Option<Uuid>,
    pub updated_at: OffsetDateTime,
}

impl WorkingCopy {
    /// This save of the copy, which the next one says it was made on top of.
    pub fn version(&self) -> DocumentVersion {
        DocumentVersion::of(self.updated_at)
    }
}

/// The fields a save of the copy carries.
pub struct CopyFields {
    pub title: String,
    pub summary: String,
    pub body_markdown: String,
    pub cover_image: Option<String>,
    pub metadata: Value,
}

/// What a save of the copy was made on top of, and by whom.
pub struct WrittenOn {
    /// The live version the text was written against.
    pub base: DocumentVersion,
    /// The copy the editor last read or wrote; `None` when it had none.
    pub copy: Option<DocumentVersion>,
    pub writer: Uuid,
}

/// How a save of the copy ended.
#[derive(Debug, PartialEq)]
pub enum SavedCopy {
    Saved(WorkingCopy),
    /// Another editor wrote the open copy since this one read it, so nothing was written over it.
    ReplacedElsewhere(WorkingCopy),
    NoSuchDocument,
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
        "select d.slug, w.base_version, w.title, w.summary, w.body_markdown, w.cover_image, w.metadata, w.source, w.writer, w.updated_at
         from document_working_copies w join documents d on d.id = w.document_id
         where d.slug = $1 and w.closed_at is null",
    )
    .bind(slug)
    .fetch_optional(pool)
    .await?)
}

/// Saves the owner's copy of `slug`. A copy that is closed starts again; an open one is written over only by an editor that has
/// seen it.
pub async fn save_copy(
    pool: &PgPool,
    slug: &str,
    fields: &CopyFields,
    on: &WrittenOn,
) -> Result<SavedCopy, AppError> {
    let written = sqlx::query(
        "insert into document_working_copies as copy
             (document_id, base_version, title, summary, body_markdown, cover_image, metadata, source, writer)
         select id, $2, $3, $4, $5, $6, $7, 'owner', $8 from documents where slug = $1
         on conflict (document_id) do update set
             base_version = excluded.base_version,
             title = excluded.title, summary = excluded.summary, body_markdown = excluded.body_markdown,
             cover_image = excluded.cover_image, metadata = excluded.metadata,
             source = excluded.source, writer = excluded.writer, run_id = null,
             updated_at = now(), closed_at = null, closed_how = null
         where copy.closed_at is not null or copy.writer = excluded.writer or copy.updated_at = $9",
    )
    .bind(slug)
    .bind(on.base.to_string())
    .bind(&fields.title)
    .bind(&fields.summary)
    .bind(&fields.body_markdown)
    .bind(&fields.cover_image)
    .bind(&fields.metadata)
    .bind(on.writer)
    .bind(on.copy.map(DocumentVersion::saved_at))
    .execute(pool)
    .await?;
    let saved = written.rows_affected() > 0;
    Ok(match open_copy(pool, slug).await? {
        Some(copy) if saved => SavedCopy::Saved(copy),
        Some(copy) => SavedCopy::ReplacedElsewhere(copy),
        None => SavedCopy::NoSuchDocument,
    })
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
