//! Postgres reads and writes for the Library's saved views (migration 0075).

use sqlx::PgPool;
use uuid::Uuid;

use crate::app::ports::ChangeNote;
use crate::error::AppError;
use crate::infra::agent::journal::commit_noted;

/// How many views the Library shows. Older ones stay stored but are not listed.
const VIEWS_LISTED: i64 = 8;

#[derive(sqlx::FromRow)]
pub struct StoredSavedView {
    pub name: String,
    pub status: String,
    pub query: String,
    pub sort: String,
}

pub struct PgSavedViewRepository {
    pool: PgPool,
}

impl PgSavedViewRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// The owner's newest views, oldest first so a new one appears last. `all` also returns the older ones the Library
    /// does not list, which the assistant needs to find a view by name.
    pub async fn list(&self, user_id: Uuid, all: bool) -> Result<Vec<StoredSavedView>, AppError> {
        Ok(sqlx::query_as(
            "select name, status, query, sort from ( \
                select name, status, query, sort, saved_at from library_saved_views \
                where user_id = $1 order by saved_at desc limit $2 \
             ) newest order by saved_at",
        )
        .bind(user_id)
        .bind(if all { i64::MAX } else { VIEWS_LISTED })
        .fetch_all(&self.pool)
        .await?)
    }

    /// Removes a view by name (any case); whether there was one. `note` is the assistant's journal row, written in the same
    /// transaction.
    pub async fn remove(
        &self,
        user_id: Uuid,
        name: &str,
        note: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            "delete from library_saved_views where user_id = $1 and lower(name) = lower($2)",
        )
        .bind(user_id)
        .bind(name)
        .execute(&mut *tx)
        .await?;
        if result.rows_affected() == 0 {
            return Ok(false);
        }
        commit_noted(tx, note).await?;
        Ok(true)
    }

    /// Saves a view, replacing the one with the same name (any case) and making it the newest. `note` is the assistant's
    /// journal row, written in the same transaction.
    pub async fn save(
        &self,
        user_id: Uuid,
        view: &StoredSavedView,
        note: Option<&ChangeNote>,
    ) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "insert into library_saved_views (user_id, name, status, query, sort) \
             values ($1, $2, $3, $4, $5) \
             on conflict (user_id, lower(name)) do update \
             set name = excluded.name, status = excluded.status, query = excluded.query, \
                 sort = excluded.sort, saved_at = now()",
        )
        .bind(user_id)
        .bind(&view.name)
        .bind(&view.status)
        .bind(&view.query)
        .bind(&view.sort)
        .execute(&mut *tx)
        .await?;
        commit_noted(tx, note).await
    }
}
