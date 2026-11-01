//! The owner's writing record, read for the AuthorTools goals card: when posts went
//! out, when drafts were worked on, and how many words were published lately.

use sqlx::PgPool;
use time::{Date, OffsetDateTime};

use crate::error::AppError;

pub struct PgWritingRecord {
    pool: PgPool,
}

impl PgWritingRecord {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// UTC days posts were published on, since `since`.
    pub async fn published_days(&self, since: OffsetDateTime) -> Result<Vec<Date>, AppError> {
        let rows: Vec<(OffsetDateTime,)> = sqlx::query_as(
            "select published_at from documents \
             where kind = 'post' and status = 'published' and published_at >= $1",
        )
        .bind(since)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(|(at,)| at.date()).collect())
    }

    /// UTC days a post was saved while it was still a draft, since `since`. Every
    /// editor save leaves a revision, so the revisions are the record of drafting.
    pub async fn drafted_days(&self, since: OffsetDateTime) -> Result<Vec<Date>, AppError> {
        let rows: Vec<(OffsetDateTime,)> = sqlx::query_as(
            "select r.created_at from document_revisions r \
             join documents d on d.id = r.document_id \
             where d.kind = 'post' and r.status = 'draft' and r.created_at >= $1",
        )
        .bind(since)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(|(at,)| at.date()).collect())
    }

    /// Words in the posts published since `since`.
    pub async fn words_published(&self, since: OffsetDateTime) -> Result<i64, AppError> {
        let (words,): (Option<i64>,) = sqlx::query_as(
            "select sum(coalesce(array_length(regexp_split_to_array(btrim(body_markdown), '\\s+'), 1), 0))::bigint \
             from documents \
             where kind = 'post' and status = 'published' and published_at >= $1 \
               and btrim(body_markdown) <> ''",
        )
        .bind(since)
        .fetch_one(&self.pool)
        .await?;
        Ok(words.unwrap_or(0))
    }
}
