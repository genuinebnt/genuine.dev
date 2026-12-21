//! Edits waiting to be shown in the editor (migration 0105). The assistant never saves a change to a post that is live; it
//! stages the edit here, and the editor shows it as a rewrite card the owner applies and saves.

use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

/// An edit staged for a post is forgotten after this many days: an owner who has not opened the post since is not waiting for it.
const KEEP_DAYS: i32 = 14;

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct Staged {
    pub id: Uuid,
    pub slug: String,
    pub quote: String,
    pub replacement: String,
    pub run_id: Option<Uuid>,
    pub created_at: OffsetDateTime,
}

/// Stages `replacement` for `quote` in the post `slug`. Staging the same edit again returns the one already waiting.
pub async fn add(
    pool: &PgPool,
    slug: &str,
    quote: &str,
    replacement: &str,
    run: Option<Uuid>,
) -> Result<Staged, AppError> {
    if let Some(waiting) = sqlx::query_as::<_, Staged>(
        "select id, slug, quote, replacement, run_id, created_at from agent_staged_edits
         where slug = $1 and quote = $2 and replacement = $3",
    )
    .bind(slug)
    .bind(quote)
    .bind(replacement)
    .fetch_optional(pool)
    .await?
    {
        return Ok(waiting);
    }
    Ok(sqlx::query_as(
        "insert into agent_staged_edits (id, slug, quote, replacement, run_id) values ($1, $2, $3, $4, $5)
         returning id, slug, quote, replacement, run_id, created_at",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(quote)
    .bind(replacement)
    .bind(run)
    .fetch_one(pool)
    .await?)
}

/// What waits for `slug`, oldest first.
pub async fn list(pool: &PgPool, slug: &str) -> Result<Vec<Staged>, AppError> {
    Ok(sqlx::query_as(
        "select id, slug, quote, replacement, run_id, created_at from agent_staged_edits
         where slug = $1 and created_at > now() - make_interval(days => $2)
         order by created_at",
    )
    .bind(slug)
    .bind(KEEP_DAYS)
    .fetch_all(pool)
    .await?)
}

/// Drops one staged edit; `false` when it was not there.
pub async fn remove(pool: &PgPool, slug: &str, id: Uuid) -> Result<bool, AppError> {
    Ok(
        sqlx::query("delete from agent_staged_edits where id = $1 and slug = $2")
            .bind(id)
            .bind(slug)
            .execute(pool)
            .await?
            .rows_affected()
            > 0,
    )
}
