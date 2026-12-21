//! Postgres reads and writes for the calendar's ideas lane (migration 0064) and the publish
//! dates its cadence indicator reads.

use sqlx::PgPool;
use time::{Date, OffsetDateTime};
use uuid::Uuid;

use crate::app::ports::ChangeNote;
use crate::domain::IdeaDraft;
use crate::error::AppError;
use crate::infra::agent::journal;

#[derive(sqlx::FromRow)]
pub struct StoredIdea {
    pub id: Uuid,
    pub title: String,
    pub topic: Option<String>,
    pub target_date: Option<Date>,
    pub note: String,
}

pub struct PgIdeaRepository {
    pool: PgPool,
}

impl PgIdeaRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Ideas not yet turned into drafts: dated ones first, soonest first.
    pub async fn list_open(&self) -> Result<Vec<StoredIdea>, AppError> {
        Ok(sqlx::query_as(
            "select id, title, topic, target_date, note from content_ideas \
             where promoted_slug is null order by target_date nulls last, created_at",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    pub async fn get_open(&self, id: Uuid) -> Result<Option<StoredIdea>, AppError> {
        Ok(sqlx::query_as(
            "select id, title, topic, target_date, note from content_ideas \
             where id = $1 and promoted_slug is null",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?)
    }

    /// `id` lets a caller that must name the idea before the answer (the assistant's journal row) choose it.
    /// `note` is the assistant's journal row, written in the same transaction.
    pub async fn create(
        &self,
        idea: &IdeaDraft,
        id: Option<Uuid>,
        note: Option<&ChangeNote>,
    ) -> Result<StoredIdea, AppError> {
        let mut tx = self.pool.begin().await?;
        let stored = sqlx::query_as(
            "insert into content_ideas (id, title, topic, target_date, note) \
             values ($1, $2, $3, $4, $5) returning id, title, topic, target_date, note",
        )
        .bind(id.unwrap_or_else(Uuid::now_v7))
        .bind(&idea.title)
        .bind(&idea.topic)
        .bind(idea.target_date)
        .bind(&idea.note)
        .fetch_one(&mut *tx)
        .await?;
        journal::commit_noted(tx, note).await?;
        Ok(stored)
    }

    /// `None` when no open idea has `id`, in which case nothing is written, the journal row included.
    pub async fn update(
        &self,
        id: Uuid,
        idea: &IdeaDraft,
        note: Option<&ChangeNote>,
    ) -> Result<Option<StoredIdea>, AppError> {
        let mut tx = self.pool.begin().await?;
        let stored: Option<StoredIdea> = sqlx::query_as(
            "update content_ideas set title = $2, topic = $3, target_date = $4, note = $5 \
             where id = $1 and promoted_slug is null \
             returning id, title, topic, target_date, note",
        )
        .bind(id)
        .bind(&idea.title)
        .bind(&idea.topic)
        .bind(idea.target_date)
        .bind(&idea.note)
        .fetch_optional(&mut *tx)
        .await?;
        if stored.is_some() {
            journal::commit_noted(tx, note).await?;
        }
        Ok(stored)
    }

    /// Whether an open idea with `id` existed; when none did, nothing is written, the journal row included.
    pub async fn delete(&self, id: Uuid, note: Option<&ChangeNote>) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let removed =
            sqlx::query("delete from content_ideas where id = $1 and promoted_slug is null")
                .bind(id)
                .execute(&mut *tx)
                .await?
                .rows_affected()
                > 0;
        if removed {
            journal::commit_noted(tx, note).await?;
        }
        Ok(removed)
    }

    /// Records the draft an idea became; it leaves the lane but the row stays.
    pub async fn mark_promoted(&self, id: Uuid, slug: &str) -> Result<(), AppError> {
        sqlx::query("update content_ideas set promoted_slug = $2 where id = $1")
            .bind(id)
            .bind(slug)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Puts an idea back on the lane, but only if it is still the one that became the draft `slug`: an idea promoted to a
    /// different draft since is left alone. `false` when nothing changed.
    pub async fn clear_promoted(&self, id: Uuid, slug: &str) -> Result<bool, AppError> {
        let cleared = sqlx::query(
            "update content_ideas set promoted_slug = null where id = $1 and promoted_slug = $2",
        )
        .bind(id)
        .bind(slug)
        .execute(&self.pool)
        .await?
        .rows_affected();
        Ok(cleared > 0)
    }

    /// Publish times of the newest published posts, for the cadence indicator.
    pub async fn recent_publish_times(&self, limit: i64) -> Result<Vec<OffsetDateTime>, AppError> {
        Ok(sqlx::query_scalar(
            "select published_at from documents \
             where kind = 'post' and status = 'published' and published_at is not null \
             order by published_at desc limit $1",
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?)
    }
}
