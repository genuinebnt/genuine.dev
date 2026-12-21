//! Run start deduplication (docs/AGENT-PLAN.md §63 H1): a start that carries a request key claims it before it does
//! anything else, so a double tap, a retry after a network error or a reconnect starts one run and is charged once.

use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;

/// How long a key is remembered. A retry comes within seconds; a week keeps a saved offline request honest too.
const KEEP_DAYS: i32 = 7;

/// What claiming a request key found.
#[derive(Debug, PartialEq, Eq)]
pub enum Claim {
    /// Nobody used the key: the request starts `run`.
    Fresh,
    /// An earlier request with the same key started this run.
    Repeat(Uuid),
}

/// Claims `key` for `owner`, naming `run` as the run it starts. The first claim wins even when two requests race.
pub async fn claim(pool: &PgPool, owner: Uuid, key: &str, run: Uuid) -> Result<Claim, AppError> {
    sqlx::query(
        "delete from agent_run_requests where created_at < now() - make_interval(days => $1)",
    )
    .bind(KEEP_DAYS)
    .execute(pool)
    .await?;
    let claimed: Option<Uuid> = sqlx::query_scalar(
        "insert into agent_run_requests (owner_id, request_key, run_id) values ($1, $2, $3)
         on conflict (owner_id, request_key) do nothing returning run_id",
    )
    .bind(owner)
    .bind(key)
    .bind(run)
    .fetch_optional(pool)
    .await?;
    if claimed.is_some() {
        return Ok(Claim::Fresh);
    }
    let earlier: Uuid = sqlx::query_scalar(
        "select run_id from agent_run_requests where owner_id = $1 and request_key = $2",
    )
    .bind(owner)
    .bind(key)
    .fetch_one(pool)
    .await?;
    Ok(Claim::Repeat(earlier))
}

/// Gives a key back when the request it claimed did not start a run, so the caller's retry is a fresh start.
pub async fn release(pool: &PgPool, owner: Uuid, key: &str, run: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "delete from agent_run_requests where owner_id = $1 and request_key = $2 and run_id = $3",
    )
    .bind(owner)
    .bind(key)
    .bind(run)
    .execute(pool)
    .await?;
    Ok(())
}
