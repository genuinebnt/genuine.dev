//! "What changed" notes on documents (migration 0037).

use std::collections::HashMap;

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
}

impl PgDocumentChanges {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// A document's notes, newest first.
    pub async fn list(&self, document_id: Uuid) -> Result<Vec<StoredChange>, AppError> {
        Ok(sqlx::query_as::<_, StoredChange>(
            "select id, noted_on, note, created_at from document_changes
             where document_id = $1 order by created_at desc",
        )
        .bind(document_id)
        .fetch_all(&self.pool)
        .await?)
    }

    /// Adds a note dated `now`'s day.
    pub async fn add(
        &self,
        document_id: Uuid,
        note: &ChangeNote,
        now: OffsetDateTime,
    ) -> Result<StoredChange, AppError> {
        Ok(sqlx::query_as::<_, StoredChange>(
            "insert into document_changes (id, document_id, noted_on, note, created_at)
             values ($1, $2, $3, $4, $5)
             returning id, noted_on, note, created_at",
        )
        .bind(Uuid::new_v4())
        .bind(document_id)
        .bind(now.date())
        .bind(note.as_str())
        .bind(now)
        .fetch_one(&self.pool)
        .await?)
    }

    /// Removes one of a document's notes; false when it has no note with that id.
    pub async fn remove(&self, document_id: Uuid, id: Uuid) -> Result<bool, AppError> {
        let removed =
            sqlx::query("delete from document_changes where document_id = $1 and id = $2")
                .bind(document_id)
                .bind(id)
                .execute(&self.pool)
                .await?;
        Ok(removed.rows_affected() > 0)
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
