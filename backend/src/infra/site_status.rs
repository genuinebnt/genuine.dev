//! The public status figures (`api::status`), read from the database.

use std::time::Instant;

use sqlx::PgPool;

use crate::error::AppError;

pub struct StatusFigures {
    pub db_ms: f64,
    pub readers_today: i64,
    pub readers_week_ago: i64,
    pub subscribers: i64,
    pub subscribers_this_week: i64,
}

pub async fn load(pool: &PgPool) -> Result<StatusFigures, AppError> {
    let started = Instant::now();
    sqlx::query("select 1").execute(pool).await?;
    let db_ms = started.elapsed().as_secs_f64() * 1000.0;

    // Readers are distinct daily visitor hashes (see migration 0007), so "today" and
    // "the same day last week, up to this time" compare like with like.
    let (readers_today, readers_week_ago): (i64, i64) = sqlx::query_as(
        "select \
           count(distinct visitor_hash) filter (where occurred_at >= date_trunc('day', now())), \
           count(distinct visitor_hash) filter (where occurred_at >= date_trunc('day', now()) - interval '7 days' \
                                                 and occurred_at < now() - interval '7 days') \
         from page_views \
         where occurred_at >= date_trunc('day', now()) - interval '7 days'",
    )
    .fetch_one(pool)
    .await?;

    let (subscribers, subscribers_this_week): (i64, i64) = sqlx::query_as(
        "select count(*), count(*) filter (where confirmed_at > now() - interval '7 days') \
         from subscribers where status = 'confirmed'",
    )
    .fetch_one(pool)
    .await?;

    Ok(StatusFigures {
        db_ms,
        readers_today,
        readers_week_ago,
        subscribers,
        subscribers_this_week,
    })
}
