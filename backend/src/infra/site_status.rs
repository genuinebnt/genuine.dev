//! The public status figures (`api::status`), read from the database.

use std::time::Instant;

use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::restore_drill::{self, assess::Alert};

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

// ── uptime probes, deploys and incidents (the public /status page) ────────────────────────────────────

/// Checks older than this are dropped; the page shows 90 days.
const PROBE_RETENTION_DAYS: i32 = 90;
/// Failed checks in a row that open an incident, so one dropped request is not an outage.
const FAILURES_TO_OPEN_INCIDENT: usize = 2;
/// A probe script that was offline for a day posts at most this many queued checks at once.
pub const MAX_PROBES_PER_BATCH: usize = 5000;

/// One check of the public site, as `scripts/probe.sh` reports it.
#[derive(Debug, Deserialize)]
pub struct NewProbe {
    #[serde(with = "time::serde::rfc3339")]
    pub at: OffsetDateTime,
    pub ok: bool,
    pub latency_ms: Option<i32>,
}

/// What `deploy/deploy.sh` reports when it finishes, whether the release went live or not.
#[derive(Debug, Deserialize)]
pub struct NewDeploy {
    pub sha: String,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub finished_at: OffsetDateTime,
    pub ok: bool,
    #[serde(default)]
    pub rolled_back: bool,
}

#[derive(Debug, PartialEq, Eq)]
enum IncidentAction {
    Open,
    Close,
    Nothing,
}

/// The incident state machine: `recent` holds the earlier checks newest first, `has_open_incident` whether an
/// automatic incident is still running. Pure so the rules can be tested without a database.
fn incident_action(recent: &[bool], ok: bool, has_open_incident: bool) -> IncidentAction {
    if ok {
        return if has_open_incident {
            IncidentAction::Close
        } else {
            IncidentAction::Nothing
        };
    }
    let earlier_failures = FAILURES_TO_OPEN_INCIDENT - 1;
    let failed_in_a_row =
        recent.len() >= earlier_failures && recent[..earlier_failures].iter().all(|ok| !ok);
    if failed_in_a_row && !has_open_incident {
        IncidentAction::Open
    } else {
        IncidentAction::Nothing
    }
}

/// Stores checks oldest first, opening and closing automatic incidents as the sequence demands.
/// Re-posted checks (same instant) are ignored, so a script can safely retry its whole queue.
pub async fn record_probes(
    pool: &PgPool,
    hub: &NotificationHub,
    mut probes: Vec<NewProbe>,
) -> Result<usize, AppError> {
    probes.sort_by_key(|probe| probe.at);
    let mut stored = 0;
    for probe in probes {
        let inserted = sqlx::query(
            "insert into uptime_probes (at, ok, latency_ms) values ($1, $2, $3) on conflict (at) do nothing",
        )
        .bind(probe.at)
        .bind(probe.ok)
        .bind(probe.latency_ms)
        .execute(pool)
        .await?
        .rows_affected();
        if inserted == 0 {
            continue;
        }
        stored += 1;
        apply_incident_rules(pool, hub, &probe).await?;
    }
    sqlx::query("delete from uptime_probes where at < now() - make_interval(days => $1)")
        .bind(PROBE_RETENTION_DAYS)
        .execute(pool)
        .await?;
    Ok(stored)
}

async fn apply_incident_rules(
    pool: &PgPool,
    hub: &NotificationHub,
    probe: &NewProbe,
) -> Result<(), AppError> {
    let earlier: Vec<(bool, OffsetDateTime)> =
        sqlx::query_as("select ok, at from uptime_probes where at < $1 order by at desc limit $2")
            .bind(probe.at)
            .bind(FAILURES_TO_OPEN_INCIDENT as i64)
            .fetch_all(pool)
            .await?;
    let open_incident: Option<Uuid> = sqlx::query_scalar(
        "select id from incidents where ended_at is null and automatic order by started_at desc limit 1",
    )
    .fetch_optional(pool)
    .await?;
    let recent: Vec<bool> = earlier.iter().map(|(ok, _)| *ok).collect();

    match incident_action(&recent, probe.ok, open_incident.is_some()) {
        IncidentAction::Open => {
            let first_failure = earlier.first().map_or(probe.at, |(_, at)| *at);
            sqlx::query(
                "insert into incidents (id, started_at, title, body) values ($1, $2, $3, $4)",
            )
            .bind(Uuid::now_v7())
            .bind(first_failure)
            .bind("Site not answering")
            .bind("Two checks in a row failed. Opened automatically; it closes itself when the site answers again.")
            .execute(pool)
            .await?;
            insert_notification(
                &PgNotificationRepository::new(pool.clone()),
                hub,
                "site_down",
                "The site is not answering",
                "The uptime probe failed twice in a row.",
                Some("/status"),
                None,
            )
            .await?;
        }
        IncidentAction::Close => {
            sqlx::query("update incidents set ended_at = $2 where id = $1")
                .bind(open_incident)
                .bind(probe.at)
                .execute(pool)
                .await?;
        }
        IncidentAction::Nothing => {}
    }
    Ok(())
}

/// Stores a finished deploy; a failed or rolled-back release notifies the owner.
pub async fn record_deploy(
    pool: &PgPool,
    hub: &NotificationHub,
    deploy: NewDeploy,
) -> Result<Uuid, AppError> {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into deploys (id, sha, started_at, finished_at, ok, rolled_back) \
         values ($1, $2, $3, $4, $5, $6)",
    )
    .bind(id)
    .bind(&deploy.sha)
    .bind(deploy.started_at)
    .bind(deploy.finished_at)
    .bind(deploy.ok)
    .bind(deploy.rolled_back)
    .execute(pool)
    .await?;
    if !deploy.ok {
        let short: String = deploy.sha.chars().take(7).collect();
        let outcome = if deploy.rolled_back {
            "failed and was rolled back"
        } else {
            "failed and was not rolled back"
        };
        insert_notification(
            &PgNotificationRepository::new(pool.clone()),
            hub,
            "deploy_failed",
            "A deploy failed",
            &format!("Release {short} {outcome}."),
            Some("/admin/settings/deploy"),
            None,
        )
        .await?;
    }
    Ok(id)
}

#[derive(Debug, Serialize)]
pub struct UptimeDay {
    pub day: String,
    /// Share of checks that passed, 0 to 100; `None` for a day with no checks.
    pub uptime: Option<f64>,
}

#[derive(Debug, Serialize)]
pub struct LatestProbe {
    #[serde(with = "time::serde::rfc3339")]
    pub at: OffsetDateTime,
    pub ok: bool,
    pub latency_ms: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct DeployRecord {
    /// Seven characters; the full hash adds nothing on a public page.
    pub sha: String,
    #[serde(with = "time::serde::rfc3339")]
    pub finished_at: OffsetDateTime,
    pub seconds: i64,
    pub outcome: &'static str,
}

#[derive(Debug, Serialize)]
pub struct IncidentRecord {
    pub title: String,
    pub body: String,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    pub ended_at: Option<OffsetDateTime>,
}

/// Only whether the newest dump exists and was proven restorable: sizes and errors stay in the admin.
#[derive(Debug, Serialize)]
pub struct BackupSummary {
    #[serde(with = "time::serde::rfc3339")]
    pub dumped_at: OffsetDateTime,
    pub ok: bool,
    pub restore_ok: Option<bool>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub restore_checked_at: Option<OffsetDateTime>,
}

#[derive(Debug, Serialize)]
pub struct StatusHistory {
    pub uptime_30: Option<f64>,
    pub uptime_90: Option<f64>,
    pub latest_probe: Option<LatestProbe>,
    pub days: Vec<UptimeDay>,
    pub deploys: Vec<DeployRecord>,
    pub incidents: Vec<IncidentRecord>,
    pub backup: Option<BackupSummary>,
    pub restore_drill: RestoreDrillSummary,
}

/// The restore drill's verdict without its reason: failure text stays in the admin.
#[derive(Debug, Serialize)]
pub struct RestoreDrillSummary {
    pub alert: Alert,
    #[serde(with = "time::serde::rfc3339::option")]
    pub passed_at: Option<OffsetDateTime>,
}

const DEPLOYS_SHOWN: i64 = 8;
const INCIDENTS_SHOWN: i64 = 8;

pub async fn load_history(pool: &PgPool) -> Result<StatusHistory, AppError> {
    Ok(StatusHistory {
        uptime_30: uptime_percent(pool, 30).await?,
        uptime_90: uptime_percent(pool, 90).await?,
        latest_probe: latest_probe(pool).await?,
        days: daily_uptime(pool).await?,
        deploys: recent_deploys(pool).await?,
        incidents: recent_incidents(pool).await?,
        backup: newest_backup(pool).await?,
        restore_drill: {
            let status = restore_drill::status(pool, OffsetDateTime::now_utc()).await?;
            RestoreDrillSummary {
                alert: status.alert,
                passed_at: status.last_passed_at,
            }
        },
    })
}

async fn uptime_percent(pool: &PgPool, days: i32) -> Result<Option<f64>, AppError> {
    let percent: Option<f64> = sqlx::query_scalar(
        "select (100.0 * count(*) filter (where ok) / nullif(count(*), 0))::float8 \
         from uptime_probes where at >= now() - make_interval(days => $1)",
    )
    .bind(days)
    .fetch_one(pool)
    .await?;
    Ok(percent)
}

async fn latest_probe(pool: &PgPool) -> Result<Option<LatestProbe>, AppError> {
    let row: Option<(OffsetDateTime, bool, Option<i32>)> =
        sqlx::query_as("select at, ok, latency_ms from uptime_probes order by at desc limit 1")
            .fetch_optional(pool)
            .await?;
    Ok(row.map(|(at, ok, latency_ms)| LatestProbe { at, ok, latency_ms }))
}

async fn daily_uptime(pool: &PgPool) -> Result<Vec<UptimeDay>, AppError> {
    let rows: Vec<(String, Option<f64>)> = sqlx::query_as(
        "select to_char(day, 'YYYY-MM-DD'), \
                (100.0 * count(p.at) filter (where p.ok) / nullif(count(p.at), 0))::float8 \
         from generate_series(date_trunc('day', now()) - make_interval(days => $1 - 1), \
                              date_trunc('day', now()), interval '1 day') as day \
         left join uptime_probes p on date_trunc('day', p.at) = day \
         group by day order by day",
    )
    .bind(PROBE_RETENTION_DAYS)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(day, uptime)| UptimeDay { day, uptime })
        .collect())
}

async fn recent_deploys(pool: &PgPool) -> Result<Vec<DeployRecord>, AppError> {
    let rows: Vec<(String, OffsetDateTime, OffsetDateTime, bool, bool)> = sqlx::query_as(
        "select sha, started_at, finished_at, ok, rolled_back \
         from deploys order by started_at desc limit $1",
    )
    .bind(DEPLOYS_SHOWN)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(
            |(sha, started_at, finished_at, ok, rolled_back)| DeployRecord {
                sha: sha.chars().take(7).collect(),
                finished_at,
                seconds: (finished_at - started_at).whole_seconds(),
                outcome: match (ok, rolled_back) {
                    (true, _) => "live",
                    (false, true) => "rolled_back",
                    (false, false) => "failed",
                },
            },
        )
        .collect())
}

async fn recent_incidents(pool: &PgPool) -> Result<Vec<IncidentRecord>, AppError> {
    let rows: Vec<(String, String, OffsetDateTime, Option<OffsetDateTime>)> = sqlx::query_as(
        "select title, body, started_at, ended_at from incidents \
         where started_at >= now() - make_interval(days => $1) \
         order by started_at desc limit $2",
    )
    .bind(PROBE_RETENTION_DAYS)
    .bind(INCIDENTS_SHOWN)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(title, body, started_at, ended_at)| IncidentRecord {
            title,
            body,
            started_at,
            ended_at,
        })
        .collect())
}

async fn newest_backup(pool: &PgPool) -> Result<Option<BackupSummary>, AppError> {
    let row: Option<(OffsetDateTime, bool, Option<bool>, Option<OffsetDateTime>)> = sqlx::query_as(
        "select finished_at, ok, restore_ok, restore_checked_at \
         from backup_runs order by started_at desc limit 1",
    )
    .fetch_optional(pool)
    .await?;
    Ok(row.map(
        |(dumped_at, ok, restore_ok, restore_checked_at)| BackupSummary {
            dumped_at,
            ok,
            restore_ok,
            restore_checked_at,
        },
    ))
}

#[cfg(test)]
mod incident_tests {
    use super::{IncidentAction, incident_action};

    #[test]
    fn a_single_failure_does_not_open_an_incident() {
        assert_eq!(
            incident_action(&[true], false, false),
            IncidentAction::Nothing
        );
    }

    #[test]
    fn two_failures_in_a_row_open_an_incident() {
        assert_eq!(
            incident_action(&[false, true], false, false),
            IncidentAction::Open
        );
    }

    #[test]
    fn a_third_failure_does_not_open_a_second_incident() {
        assert_eq!(
            incident_action(&[false, false], false, true),
            IncidentAction::Nothing
        );
    }

    #[test]
    fn the_first_success_closes_the_open_incident() {
        assert_eq!(
            incident_action(&[false, false], true, true),
            IncidentAction::Close
        );
    }

    #[test]
    fn a_failure_with_no_earlier_checks_is_not_an_incident() {
        assert_eq!(incident_action(&[], false, false), IncidentAction::Nothing);
    }
}
