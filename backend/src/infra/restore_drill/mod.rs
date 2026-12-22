//! Restore drills: proof, repeated every month, that the backups can rebuild the site.
//!
//! Two kinds, because two things hold the site. The `content` drill restores the GitHub content
//! backup into a throwaway database inside the API ([`content`]). The `dump` drill restores the
//! nightly Postgres dump; only the host can start a throwaway Postgres, so the API queues it and
//! `scripts/restore-drill.sh` claims it and reports through `/api/ops/restore-drills`.
//! [`status`] folds both, and the backups' own age, into the verdict the Status page, the
//! health card and Settings → Backup show.

pub mod assess;
pub mod content;

use serde::{Deserialize, Serialize};
use sqlx::types::Json;
use sqlx::{FromRow, PgPool};
use time::{Date, Duration, Month, OffsetDateTime, Time};
use uuid::Uuid;

use crate::error::AppError;
use crate::infra::content_backup::{self, Schedule};
use crate::infra::jobs::{JobRow, OwnRun};
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};

use self::assess::{Alert, Evidence, FinishedDrill, assess};

/// Scheduled drills start on the first of the month at this hour, UTC: after the 03:00 backups.
const SCHEDULED_HOUR_UTC: u8 = 4;
const TICK: std::time::Duration = std::time::Duration::from_secs(600);
/// A drill that has been running this long was cut off by a restart or crash.
const ABANDONED_AFTER: Duration = Duration::minutes(30);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Source {
    Content,
    Dump,
}

impl Source {
    fn as_str(self) -> &'static str {
        match self {
            Source::Content => "content",
            Source::Dump => "dump",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Trigger {
    Manual,
    Schedule,
}

impl Trigger {
    fn as_str(self) -> &'static str {
        match self {
            Trigger::Manual => "manual",
            Trigger::Schedule => "schedule",
        }
    }
}

/// One thing a drill verified. `detail` says what was found, pass or fail.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DrillCheck {
    pub name: String,
    pub ok: bool,
    pub detail: String,
}

/// Rows of one kind in the live database against the restored one.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiffLine {
    pub label: String,
    pub live: i64,
    pub restored: i64,
}

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct DrillRun {
    pub id: Uuid,
    pub source: String,
    pub trigger: String,
    pub state: String,
    #[serde(with = "time::serde::rfc3339")]
    pub requested_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    pub started_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub finished_at: Option<OffsetDateTime>,
    pub ok: Option<bool>,
    pub backup_ref: Option<String>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub backup_taken_at: Option<OffsetDateTime>,
    pub checks: Json<Vec<DrillCheck>>,
    pub diff: Json<Vec<DiffLine>>,
    pub error: Option<String>,
}

const DRILL_COLUMNS: &str = "id, source, trigger, state, requested_at, started_at, finished_at, ok, \
     backup_ref, backup_taken_at, checks, diff, error";

/// What a drill found, whichever side ran it.
#[derive(Debug, Clone, Deserialize)]
pub struct DrillResult {
    pub backup_ref: Option<String>,
    #[serde(default, with = "time::serde::rfc3339::option")]
    pub backup_taken_at: Option<OffsetDateTime>,
    #[serde(default)]
    pub checks: Vec<DrillCheck>,
    #[serde(default)]
    pub diff: Vec<DiffLine>,
    /// Set when the drill could not get as far as checking, such as a dump that would not load.
    pub error: Option<String>,
}

impl DrillResult {
    fn failure(&self) -> Option<String> {
        if let Some(error) = &self.error {
            return Some(error.clone());
        }
        self.checks
            .iter()
            .find(|check| !check.ok)
            .map(|check| format!("{}: {}", check.name, check.detail))
    }
}

/// The verdict shown next to the backups.
#[derive(Debug, Serialize)]
pub struct DrillStatus {
    pub alert: Alert,
    pub reason: String,
    #[serde(with = "time::serde::rfc3339::option")]
    pub newest_good_dump: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub newest_good_content_backup: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub last_passed_at: Option<OffsetDateTime>,
}

pub async fn recent(pool: &PgPool, limit: i64) -> Result<Vec<DrillRun>, AppError> {
    Ok(sqlx::query_as::<_, DrillRun>(sqlx::AssertSqlSafe(format!(
        "select {DRILL_COLUMNS} from restore_drills order by requested_at desc limit $1"
    )))
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

/// Closes drills a restart or a dead host left in `running`, so the next one is not blocked.
async fn close_abandoned(pool: &PgPool) -> Result<(), AppError> {
    sqlx::query(
        "update restore_drills set state = 'done', ok = false, finished_at = now(), \
         error = 'The drill was interrupted before it finished.' \
         where state = 'running' and started_at < now() - make_interval(secs => $1)",
    )
    .bind(ABANDONED_AFTER.as_seconds_f64())
    .execute(pool)
    .await?;
    Ok(())
}

async fn open_drill_exists(pool: &PgPool, source: Source) -> Result<bool, AppError> {
    Ok(sqlx::query_scalar(
        "select exists(select 1 from restore_drills where source = $1 and state <> 'done')",
    )
    .bind(source.as_str())
    .fetch_one(pool)
    .await?)
}

/// Starts the drills that can run now and returns them: the content drill (in the background)
/// when a content backup is configured, and a queued dump drill for the host. A source that
/// already has a drill open is left alone.
pub async fn start(
    pool: &PgPool,
    hub: &NotificationHub,
    upload_dir: &str,
    trigger: Trigger,
) -> Result<Vec<Uuid>, AppError> {
    close_abandoned(pool).await?;
    let mut started = Vec::new();
    if content_backup::is_configured(pool).await?
        && !open_drill_exists(pool, Source::Content).await?
    {
        let id: Uuid = sqlx::query_scalar(
            "insert into restore_drills (source, trigger, state, started_at) \
             values ('content', $1, 'running', now()) returning id",
        )
        .bind(trigger.as_str())
        .fetch_one(pool)
        .await?;
        let (pool, hub, upload_dir) = (pool.clone(), hub.clone(), upload_dir.to_owned());
        tokio::spawn(async move {
            let result = content::run(&pool, std::path::Path::new(&upload_dir)).await;
            if let Err(err) = finish(&pool, &hub, id, result).await {
                tracing::warn!("recording the content restore drill failed: {err}");
            }
        });
        started.push(id);
    }
    if !open_drill_exists(pool, Source::Dump).await? {
        started.push(
            sqlx::query_scalar(
                "insert into restore_drills (source, trigger, state) values ('dump', $1, 'queued') \
                 returning id",
            )
            .bind(trigger.as_str())
            .fetch_one(pool)
            .await?,
        );
    }
    if started.is_empty() {
        return Err(AppError::Validation(
            "a restore drill is already running".to_owned(),
        ));
    }
    Ok(started)
}

/// The host takes the oldest queued dump drill. Atomic, so two polls never run the same drill.
pub async fn claim_queued_dump(pool: &PgPool) -> Result<Option<Uuid>, AppError> {
    close_abandoned(pool).await?;
    Ok(sqlx::query_scalar(
        "update restore_drills set state = 'running', started_at = now() \
         where id = (select id from restore_drills where source = 'dump' and state = 'queued' \
                     order by requested_at limit 1 for update skip locked) \
         returning id",
    )
    .fetch_optional(pool)
    .await?)
}

/// Stores the host's result for a dump drill it claimed. `false` when no such running drill exists.
pub async fn record_dump_result(
    pool: &PgPool,
    hub: &NotificationHub,
    id: Uuid,
    result: DrillResult,
) -> Result<bool, AppError> {
    let running: bool = sqlx::query_scalar(
        "select exists(select 1 from restore_drills \
         where id = $1 and source = 'dump' and state = 'running')",
    )
    .bind(id)
    .fetch_one(pool)
    .await?;
    if !running {
        return Ok(false);
    }
    finish(pool, hub, id, Ok(result)).await?;
    Ok(true)
}

/// Writes a drill's outcome and tells the owner when it failed. A drill that could not even run
/// is recorded as failed with the reason, never lost.
async fn finish(
    pool: &PgPool,
    hub: &NotificationHub,
    id: Uuid,
    outcome: Result<DrillResult, AppError>,
) -> Result<(), AppError> {
    let result = outcome.unwrap_or_else(|err| DrillResult {
        backup_ref: None,
        backup_taken_at: None,
        checks: Vec::new(),
        diff: Vec::new(),
        error: Some(err.to_string()),
    });
    let failure = result.failure();
    sqlx::query(
        "update restore_drills set state = 'done', finished_at = now(), ok = $2, backup_ref = $3, \
         backup_taken_at = $4, checks = $5, diff = $6, error = $7 where id = $1",
    )
    .bind(id)
    .bind(failure.is_none())
    .bind(&result.backup_ref)
    .bind(result.backup_taken_at)
    .bind(Json(&result.checks))
    .bind(Json(&result.diff))
    .bind(&failure)
    .execute(pool)
    .await?;
    if let Some(reason) = failure {
        insert_notification(
            &PgNotificationRepository::new(pool.clone()),
            hub,
            "restore_drill_failed",
            "Restore drill failed",
            &reason,
            Some("/admin/settings/backup"),
            None,
        )
        .await?;
    }
    Ok(())
}

pub async fn status(pool: &PgPool, now: OffsetDateTime) -> Result<DrillStatus, AppError> {
    let newest_good_dump: Option<OffsetDateTime> =
        sqlx::query_scalar("select max(finished_at) from backup_runs where ok")
            .fetch_one(pool)
            .await?;
    let newest_good_content_backup: Option<OffsetDateTime> =
        sqlx::query_scalar("select max(finished_at) from content_backup_runs where ok")
            .fetch_one(pool)
            .await?;
    let latest_finished = sqlx::query_as::<_, (String, bool, OffsetDateTime, Option<String>)>(
        "select distinct on (source) source, ok, finished_at, error from restore_drills \
         where state = 'done' order by source, finished_at desc",
    )
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|(source, ok, finished_at, failure)| FinishedDrill {
        source: if source == "dump" { "dump" } else { "content" },
        ok,
        finished_at,
        failure,
    })
    .collect();
    let newest_passed_drill: Option<OffsetDateTime> =
        sqlx::query_scalar("select max(finished_at) from restore_drills where ok")
            .fetch_one(pool)
            .await?;
    let oldest_unclaimed_dump_drill: Option<OffsetDateTime> = sqlx::query_scalar(
        "select min(requested_at) from restore_drills where source = 'dump' and state = 'queued'",
    )
    .fetch_one(pool)
    .await?;
    let (alert, reason) = assess(&Evidence {
        now,
        newest_good_dump,
        newest_good_content: newest_good_content_backup,
        content_backup_is_scheduled: content_backup::schedule(pool).await? != Schedule::Off,
        latest_finished,
        newest_passed_drill,
        oldest_unclaimed_dump_drill,
    });
    Ok(DrillStatus {
        alert,
        reason,
        newest_good_dump,
        newest_good_content_backup,
        last_passed_at: newest_passed_drill,
    })
}

/// The first of this month at 04:00 UTC once it has passed, otherwise the first of last month.
fn latest_monthly_slot(now: OffsetDateTime) -> OffsetDateTime {
    let slot_in = |year: i32, month: Month| {
        Date::from_calendar_date(year, month, 1)
            .ok()
            .zip(Time::from_hms(SCHEDULED_HOUR_UTC, 0, 0).ok())
            .map(|(date, time)| date.with_time(time).assume_utc())
    };
    let this_month = slot_in(now.year(), now.month());
    match this_month {
        Some(slot) if slot <= now => slot,
        _ => {
            let (year, month) = match now.month() {
                Month::January => (now.year() - 1, Month::December),
                other => (now.year(), other.previous()),
            };
            slot_in(year, month).unwrap_or(now)
        }
    }
}

fn is_due(last_scheduled: Option<OffsetDateTime>, now: OffsetDateTime) -> bool {
    last_scheduled.is_none_or(|last| last < latest_monthly_slot(now))
}

/// The monthly drill among the background jobs: the newest one of either kind, started by hand or not.
pub async fn as_job(pool: &PgPool, now: OffsetDateTime) -> Result<JobRow, AppError> {
    let last: Option<OwnRun> = sqlx::query_as(
        "select coalesce(started_at, requested_at), finished_at, \
                case when ok = false then coalesce(error, 'a check failed') end \
         from restore_drills where state = 'done' order by finished_at desc limit 1",
    )
    .fetch_optional(pool)
    .await?;
    // Any day 32 days after a first is in the following month.
    let next = latest_monthly_slot(latest_monthly_slot(now) + time::Duration::days(32));
    Ok(JobRow {
        next_at: Some(next),
        ..JobRow::own(
            "restore_drill",
            "Prove the backups restore",
            "monthly",
            last,
        )
    })
}

/// Checks every ten minutes whether this month's drill is owed. A failed drill counts as the
/// month's drill: it is reported once, not retried every ten minutes.
pub fn spawn_monthly_worker(pool: PgPool, hub: NotificationHub, upload_dir: String) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(TICK);
        loop {
            interval.tick().await;
            if let Err(err) = start_if_due(&pool, &hub, &upload_dir).await {
                tracing::warn!("scheduled restore drill check failed: {err}");
            }
        }
    });
}

async fn start_if_due(
    pool: &PgPool,
    hub: &NotificationHub,
    upload_dir: &str,
) -> Result<(), AppError> {
    let last: Option<OffsetDateTime> = sqlx::query_scalar(
        "select max(requested_at) from restore_drills where trigger = 'schedule'",
    )
    .fetch_one(pool)
    .await?;
    if !is_due(last, OffsetDateTime::now_utc()) {
        return Ok(());
    }
    // Nothing owes a drill on a fresh install with no dumps and no content backup yet.
    let anything_to_prove: bool = sqlx::query_scalar(
        "select exists(select 1 from backup_runs where ok) \
             or exists(select 1 from content_backup_runs where ok)",
    )
    .fetch_one(pool)
    .await?;
    if !anything_to_prove {
        return Ok(());
    }
    start(pool, hub, upload_dir, Trigger::Schedule).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    #[test]
    fn monthly_slot_is_the_first_at_four_once_it_has_passed() {
        assert_eq!(
            latest_monthly_slot(datetime!(2026-11-10 12:00 UTC)),
            datetime!(2026-11-01 04:00 UTC)
        );
    }

    #[test]
    fn monthly_slot_before_four_on_the_first_is_last_months() {
        assert_eq!(
            latest_monthly_slot(datetime!(2026-11-01 03:30 UTC)),
            datetime!(2026-10-01 04:00 UTC)
        );
    }

    #[test]
    fn monthly_slot_in_january_looks_back_into_december() {
        assert_eq!(
            latest_monthly_slot(datetime!(2027-01-01 03:00 UTC)),
            datetime!(2026-12-01 04:00 UTC)
        );
    }

    #[test]
    fn a_drill_is_owed_until_one_starts_after_the_slot() {
        let now = datetime!(2026-11-10 12:00 UTC);
        assert!(is_due(None, now));
        assert!(is_due(Some(datetime!(2026-10-01 04:00:10 UTC)), now));
        assert!(!is_due(Some(datetime!(2026-11-01 04:00:10 UTC)), now));
    }

    #[test]
    fn a_failure_is_the_error_when_given_else_the_first_failed_check() {
        let mut result = DrillResult {
            backup_ref: None,
            backup_taken_at: None,
            checks: vec![
                DrillCheck {
                    name: "a".to_owned(),
                    ok: true,
                    detail: String::new(),
                },
                DrillCheck {
                    name: "uploads".to_owned(),
                    ok: false,
                    detail: "2 missing".to_owned(),
                },
            ],
            diff: Vec::new(),
            error: None,
        };
        assert_eq!(result.failure().as_deref(), Some("uploads: 2 missing"));
        result.error = Some("could not load".to_owned());
        assert_eq!(result.failure().as_deref(), Some("could not load"));
    }
}
