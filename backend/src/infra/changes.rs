//! "What changed" notes on documents (migration 0037), their kept revisions for the diff
//! (0050) and the site-wide changelog feed (0051).

use std::collections::HashMap;

use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::{Date, OffsetDateTime};
use uuid::Uuid;

use crate::domain::ChangeNote;
use crate::error::AppError;

pub struct PgDocumentChanges {
    pool: PgPool,
}

/// A change note as stored.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct StoredChange {
    pub id: Uuid,
    pub noted_on: Date,
    pub note: String,
    pub created_at: OffsetDateTime,
    /// Both revisions the note compares are still kept and differ.
    pub has_diff: bool,
}

/// A note with the published document it belongs to, for the changelog.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct ChangelogRow {
    pub id: Uuid,
    pub noted_on: Date,
    pub note: String,
    pub created_at: OffsetDateTime,
    pub slug: String,
    pub title: String,
    pub kind: String,
    pub metadata: JsonValue,
}

/// Where the next changelog page starts: just past this note in newest-first order.
#[derive(Debug, Clone, Copy)]
pub struct ChangelogCursor {
    pub created_at: OffsetDateTime,
    pub id: Uuid,
}

/// The two texts a note compares: how the document read before, and as of, the note.
pub struct ChangeTexts {
    pub document_slug: String,
    pub before: String,
    pub after: String,
}

impl PgDocumentChanges {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// A document's notes, newest first.
    pub async fn list(&self, document_id: Uuid) -> Result<Vec<StoredChange>, AppError> {
        Ok(sqlx::query_as::<_, StoredChange>(
            "select id, noted_on, note, created_at, \
             (revision_id is not null and base_revision_id is not null \
              and revision_id <> base_revision_id) as has_diff \
             from document_changes where document_id = $1 order by created_at desc",
        )
        .bind(document_id)
        .fetch_all(&self.pool)
        .await?)
    }

    /// Adds a note dated `now`'s day, remembering the revision it describes and the one it
    /// changed from, both pinned so pruning keeps them for the diff.
    ///
    /// The base is the previous note's revision, or for the first note the revision that was
    /// current when the document was published; either may be absent (no diff then).
    ///
    /// `id` lets the assistant name the note before it exists; `journal` is its journal row, written in this transaction.
    pub async fn add(
        &self,
        document_id: Uuid,
        note: &ChangeNote,
        now: OffsetDateTime,
        id: Option<Uuid>,
        journal: Option<&crate::app::ports::ChangeNote>,
    ) -> Result<StoredChange, AppError> {
        let mut tx = self.pool.begin().await?;
        let revision_id: Option<Uuid> = sqlx::query_scalar(
            "select id from document_revisions where document_id = $1 \
             order by created_at desc limit 1",
        )
        .bind(document_id)
        .fetch_optional(&mut *tx)
        .await?;
        let base_revision_id: Option<Uuid> = sqlx::query_scalar(
            "select coalesce( \
                (select revision_id from document_changes \
                  where document_id = $1 and revision_id is not null \
                  order by created_at desc limit 1), \
                (select r.id from document_revisions r join documents d on d.id = r.document_id \
                  where r.document_id = $1 and r.created_at <= d.published_at \
                  order by r.created_at desc limit 1))",
        )
        .bind(document_id)
        .fetch_one(&mut *tx)
        .await?;
        sqlx::query("update document_revisions set pinned = true where id = any($1)")
            .bind(
                vec![revision_id, base_revision_id]
                    .into_iter()
                    .flatten()
                    .collect::<Vec<_>>(),
            )
            .execute(&mut *tx)
            .await?;
        let change = sqlx::query_as::<_, StoredChange>(
            "insert into document_changes \
             (id, document_id, noted_on, note, created_at, revision_id, base_revision_id) \
             values ($1, $2, $3, $4, $5, $6, $7) \
             returning id, noted_on, note, created_at, \
             (revision_id is not null and base_revision_id is not null \
              and revision_id <> base_revision_id) as has_diff",
        )
        .bind(id.unwrap_or_else(Uuid::new_v4))
        .bind(document_id)
        .bind(now.date())
        .bind(note.as_str())
        .bind(now)
        .bind(revision_id)
        .bind(base_revision_id)
        .fetch_one(&mut *tx)
        .await?;
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(change)
    }

    /// Puts a removed note back as it was (same id, day and time). The two revisions it compared are not linked again, so
    /// "Show changes" has nothing to show for it. `false` when a note with that id is there already.
    pub async fn restore(
        &self,
        document_id: Uuid,
        change: &StoredChange,
        journal: Option<&crate::app::ports::ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let done = sqlx::query(
            "insert into document_changes (id, document_id, noted_on, note, created_at) \
             values ($1, $2, $3, $4, $5) on conflict (id) do nothing",
        )
        .bind(change.id)
        .bind(document_id)
        .bind(change.noted_on)
        .bind(&change.note)
        .bind(change.created_at)
        .execute(&mut *tx)
        .await?;
        if done.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }

    /// Removes one of a document's notes; false when it has no note with that id. `journal` is the assistant's journal row
    /// for the removal, written in this transaction.
    pub async fn remove(
        &self,
        document_id: Uuid,
        id: Uuid,
        journal: Option<&crate::app::ports::ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let removed =
            sqlx::query("delete from document_changes where document_id = $1 and id = $2")
                .bind(document_id)
                .bind(id)
                .execute(&mut *tx)
                .await?;
        if removed.rows_affected() == 0 {
            return Ok(false);
        }
        // Revisions no remaining note points at go back to the normal pruning rules.
        sqlx::query(
            "update document_revisions set pinned = false \
             where document_id = $1 and pinned and name is null \
               and not exists (select 1 from document_changes c \
                   where c.revision_id = document_revisions.id \
                      or c.base_revision_id = document_revisions.id)",
        )
        .bind(document_id)
        .execute(&mut *tx)
        .await?;
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }

    /// The two texts behind a note's diff. None when the note is unknown, its document is
    /// not published, or it has no kept revision pair (older notes, or revisions deleted).
    pub async fn texts(&self, id: Uuid) -> Result<Option<ChangeTexts>, AppError> {
        let row: Option<(String, String, String)> = sqlx::query_as(
            "select d.slug, base.body_markdown, rev.body_markdown \
             from document_changes c \
             join documents d on d.id = c.document_id and d.status = 'published' \
             join document_revisions rev on rev.id = c.revision_id \
             join document_revisions base on base.id = c.base_revision_id \
             where c.id = $1",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(row.map(|(document_slug, before, after)| ChangeTexts {
            document_slug,
            before,
            after,
        }))
    }

    /// Notes across all published posts and TILs, newest first, `limit` at a time after
    /// `after`. `topic` keeps one topic's posts (its `metadata.topic`, else first tag).
    pub async fn changelog(
        &self,
        topic: Option<&str>,
        after: Option<ChangelogCursor>,
        limit: i64,
    ) -> Result<Vec<ChangelogRow>, AppError> {
        Ok(sqlx::query_as::<_, ChangelogRow>(
            "select c.id, c.noted_on, c.note, c.created_at, d.slug, d.title, d.kind, d.metadata \
             from document_changes c join documents d on d.id = c.document_id \
             where d.status = 'published' and d.kind in ('post', 'til') \
               and ($1::text is null or lower(btrim(coalesce( \
                    nullif(btrim(d.metadata ->> 'topic'), ''), d.metadata -> 'tags' ->> 0, ''))) = $1) \
               and ($2::timestamptz is null or (c.created_at, c.id) < ($2, $3)) \
             order by c.created_at desc, c.id desc limit $4",
        )
        .bind(topic)
        .bind(after.map(|cursor| cursor.created_at))
        .bind(after.map(|cursor| cursor.id))
        .bind(limit)
        .fetch_all(&self.pool)
        .await?)
    }

    /// When each document's newest note was written, for the "updated" badge on cards.
    pub async fn latest_by_document(&self) -> Result<HashMap<Uuid, OffsetDateTime>, AppError> {
        let rows: Vec<(Uuid, OffsetDateTime)> = sqlx::query_as(
            "select document_id, max(created_at) from document_changes group by document_id",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().collect())
    }
}
