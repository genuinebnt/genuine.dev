//! Backup history written by the host's backup and restore-check scripts, and the
//! notifications raised when a dump fails, restores badly or runs unusually long.

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};

/// A dump slower than this multiple of the recent median is reported as unusually long.
const SLOW_FACTOR: f64 = 2.0;
/// Short dumps vary too much in relative terms to be worth a notification.
const SLOW_FLOOR_SECONDS: f64 = 30.0;
const MEDIAN_WINDOW: i64 = 7;

/// What `scripts/backup.sh` reports after a dump.
#[derive(Debug, Deserialize)]
pub struct NewBackupRun {
    pub kind: String,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub finished_at: OffsetDateTime,
    pub bytes: i64,
    pub ok: bool,
    pub error: Option<String>,
}

/// What `scripts/restore-check.sh` reports after restoring a dump into a throwaway database.
#[derive(Debug, Deserialize)]
pub struct RestoreOutcome {
    pub ok: bool,
    pub error: Option<String>,
}

#[derive(Debug, Serialize, FromRow)]
pub struct BackupRun {
    pub id: Uuid,
    pub kind: String,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub finished_at: OffsetDateTime,
    pub bytes: i64,
    pub ok: bool,
    pub error: Option<String>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub restore_checked_at: Option<OffsetDateTime>,
    pub restore_ok: Option<bool>,
    pub restore_error: Option<String>,
}

/// The newest runs first.
pub async fn recent(pool: &PgPool, limit: i64) -> Result<Vec<BackupRun>, AppError> {
    let rows = sqlx::query_as::<_, BackupRun>(
        "select id, kind, started_at, finished_at, bytes, ok, error, \
                restore_checked_at, restore_ok, restore_error \
         from backup_runs order by started_at desc limit $1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// Stores a dump's outcome and notifies the owner when it failed or took unusually long.
pub async fn record_run(
    pool: &PgPool,
    hub: &NotificationHub,
    run: NewBackupRun,
) -> Result<Uuid, AppError> {
    let id = Uuid::now_v7();
    let median_seconds = recent_median_seconds(pool, &run.kind).await?;
    sqlx::query(
        "insert into backup_runs (id, kind, started_at, finished_at, bytes, ok, error) \
         values ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(id)
    .bind(&run.kind)
    .bind(run.started_at)
    .bind(run.finished_at)
    .bind(run.bytes)
    .bind(run.ok)
    .bind(&run.error)
    .execute(pool)
    .await?;

    let repo = PgNotificationRepository::new(pool.clone());
    if !run.ok {
        let reason = run.error.as_deref().unwrap_or("no reason given");
        insert_notification(
            &repo,
            hub,
            "backup_failed",
            "Backup failed",
            &format!("The {} database dump did not finish: {reason}", run.kind),
            Some("/admin/analytics/server#backups"),
            None,
        )
        .await?;
    } else if is_unusually_slow(
        (run.finished_at - run.started_at).as_seconds_f64(),
        median_seconds,
    ) {
        insert_notification(
            &repo,
            hub,
            "backup_slow",
            "Backup took longer than usual",
            &format!(
                "The {} database dump took {:.0}s; recent dumps took about {:.0}s.",
                run.kind,
                (run.finished_at - run.started_at).as_seconds_f64(),
                median_seconds.unwrap_or_default()
            ),
            Some("/admin/analytics/server#backups"),
            None,
        )
        .await?;
    }
    Ok(id)
}

/// Stores the restore check's result for a dump; a failed restore notifies the owner.
/// Returns `false` when no such run exists.
pub async fn record_restore_check(
    pool: &PgPool,
    hub: &NotificationHub,
    id: Uuid,
    outcome: RestoreOutcome,
) -> Result<bool, AppError> {
    let updated = sqlx::query(
        "update backup_runs set restore_checked_at = now(), restore_ok = $2, restore_error = $3 \
         where id = $1",
    )
    .bind(id)
    .bind(outcome.ok)
    .bind(&outcome.error)
    .execute(pool)
    .await?
    .rows_affected();
    if updated == 0 {
        return Ok(false);
    }
    if !outcome.ok {
        let reason = outcome.error.as_deref().unwrap_or("no reason given");
        insert_notification(
            &PgNotificationRepository::new(pool.clone()),
            hub,
            "backup_restore_failed",
            "Backup restore check failed",
            &format!("The latest dump could not be restored: {reason}"),
            Some("/admin/analytics/server#backups"),
            None,
        )
        .await?;
    }
    Ok(true)
}

async fn recent_median_seconds(pool: &PgPool, kind: &str) -> Result<Option<f64>, AppError> {
    let median: Option<f64> = sqlx::query_scalar(
        "select percentile_cont(0.5) within group (order by seconds)::float8 from ( \
             select extract(epoch from finished_at - started_at) as seconds \
             from backup_runs where kind = $1 and ok \
             order by started_at desc limit $2 \
         ) recent",
    )
    .bind(kind)
    .bind(MEDIAN_WINDOW)
    .fetch_one(pool)
    .await?;
    Ok(median)
}

fn is_unusually_slow(seconds: f64, recent_median_seconds: Option<f64>) -> bool {
    recent_median_seconds
        .is_some_and(|median| seconds > SLOW_FLOOR_SECONDS && seconds > median * SLOW_FACTOR)
}

#[cfg(test)]
mod tests {
    use super::is_unusually_slow;

    #[test]
    fn first_ever_dump_is_never_slow() {
        assert!(!is_unusually_slow(500.0, None));
    }

    #[test]
    fn dump_over_twice_the_median_is_slow() {
        assert!(is_unusually_slow(100.0, Some(40.0)));
    }

    #[test]
    fn short_dumps_are_not_reported_even_when_relatively_slower() {
        assert!(!is_unusually_slow(20.0, Some(2.0)));
    }
}
