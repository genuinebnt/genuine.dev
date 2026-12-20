//! Postgres reads and writes for the cards pinned to the admin home (migration 0090), and the counts they show.
//! "Broken links" is counted from the content-health report, which lives with the API; this module holds the rest.

use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::domain::{IDLE_DRAFT_DAYS, PinKind};
use crate::error::AppError;

#[derive(sqlx::FromRow)]
pub struct StoredPin {
    pub id: Uuid,
    pub kind: String,
    pub last_run_at: Option<OffsetDateTime>,
    pub value: Option<i64>,
    pub note: Option<String>,
}

/// A number and the short line under it.
pub struct Reading {
    pub value: i64,
    pub note: Option<String>,
}

pub async fn list(pool: &PgPool) -> Result<Vec<StoredPin>, AppError> {
    Ok(sqlx::query_as(
        "select id, kind, last_run_at, value, note from pinned_cards order by position, pinned_at",
    )
    .fetch_all(pool)
    .await?)
}

pub async fn get(pool: &PgPool, id: Uuid) -> Result<Option<StoredPin>, AppError> {
    Ok(
        sqlx::query_as("select id, kind, last_run_at, value, note from pinned_cards where id = $1")
            .bind(id)
            .fetch_optional(pool)
            .await?,
    )
}

/// Pins `kind` at the end, unless it is pinned already; the row is returned either way.
pub async fn add(pool: &PgPool, kind: PinKind) -> Result<StoredPin, AppError> {
    Ok(sqlx::query_as(
        "insert into pinned_cards (id, kind, position) \
         values ($1, $2, (select coalesce(max(position) + 1, 0) from pinned_cards)) \
         on conflict (kind) do update set kind = excluded.kind \
         returning id, kind, last_run_at, value, note",
    )
    .bind(Uuid::new_v4())
    .bind(kind.as_str())
    .fetch_one(pool)
    .await?)
}

pub async fn remove(pool: &PgPool, id: Uuid) -> Result<bool, AppError> {
    let removed = sqlx::query("delete from pinned_cards where id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(removed.rows_affected() > 0)
}

pub async fn store_reading(
    pool: &PgPool,
    id: Uuid,
    reading: &Reading,
    now: OffsetDateTime,
) -> Result<(), AppError> {
    sqlx::query("update pinned_cards set last_run_at = $2, value = $3, note = $4 where id = $1")
        .bind(id)
        .bind(now)
        .bind(reading.value)
        .bind(&reading.note)
        .execute(pool)
        .await?;
    Ok(())
}

/// Drafts nobody has touched for [`IDLE_DRAFT_DAYS`].
pub async fn idle_drafts(pool: &PgPool) -> Result<Reading, AppError> {
    let value = sqlx::query_scalar(
        "select count(*) from documents \
         where status = 'draft' and updated_at < now() - make_interval(days => $1)",
    )
    .bind(i32::try_from(IDLE_DRAFT_DAYS).unwrap_or(i32::MAX))
    .fetch_one(pool)
    .await?;
    Ok(Reading { value, note: None })
}

/// Distinct visitors in the last seven days, and how that compares with the seven days before.
pub async fn readers_this_week(pool: &PgPool) -> Result<Reading, AppError> {
    let (this_week, last_week): (i64, i64) = sqlx::query_as(
        "select count(distinct visitor_hash) filter (where occurred_at > now() - interval '7 days'), \
                count(distinct visitor_hash) filter (where occurred_at <= now() - interval '7 days') \
         from page_views where occurred_at > now() - interval '14 days' and visitor_hash is not null",
    )
    .fetch_one(pool)
    .await?;
    Ok(Reading {
        value: this_week,
        note: trend(this_week, last_week),
    })
}

/// "▲ 12%" or "▼ 8%", and nothing when there is no earlier week to compare with.
fn trend(now: i64, before: i64) -> Option<String> {
    if before <= 0 {
        return None;
    }
    let change = (now - before) * 100 / before;
    Some(match change {
        0 => "▬ 0%".to_owned(),
        up if up > 0 => format!("▲ {up}%"),
        down => format!("▼ {}%", -down),
    })
}

pub async fn confirmed_subscribers(pool: &PgPool) -> Result<Reading, AppError> {
    let value = sqlx::query_scalar("select count(*) from subscribers where status = 'confirmed'")
        .fetch_one(pool)
        .await?;
    Ok(Reading { value, note: None })
}

#[cfg(test)]
mod tests {
    use super::trend;

    #[test]
    fn trend_names_the_direction_and_is_silent_without_an_earlier_week() {
        assert_eq!(trend(112, 100).as_deref(), Some("▲ 12%"));
        assert_eq!(trend(92, 100).as_deref(), Some("▼ 8%"));
        assert_eq!(trend(100, 100).as_deref(), Some("▬ 0%"));
        assert_eq!(trend(5, 0), None);
    }
}
