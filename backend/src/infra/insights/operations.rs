//! Operations detectors (docs/AGENT-PLAN.md §38): the restore drill, the disk, the last deploy, a burst of server errors
//! and a migration not yet applied. Backup age and AI spend live beside the site detectors in [`super::pack`]; all of
//! them also show as a one-line banner on the Settings page they point to.

use agent_insights::{Action, Detector, Fact, Finding, Severity, Subject};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use super::pack::{InsightInput, median};
use crate::error::AppError;
use crate::infra::restore_drill::assess::Alert;
use crate::infra::system_metrics::SystemMetrics;

/// What the drill verdict says, reduced to what the detector needs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DrillFact {
    pub alert: Alert,
    pub reason: String,
    pub last_passed_at: Option<OffsetDateTime>,
}

/// The newest deploy.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeployFact {
    pub sha: String,
    pub at: OffsetDateTime,
    pub ok: bool,
    pub rolled_back: bool,
}

/// What the operations detectors read.
#[derive(Debug, Clone, Default)]
pub struct OperationsFacts {
    pub drill: Option<DrillFact>,
    /// Share of the data disk (or the system disk when the data disk is not mounted) that is used, 0 to 1.
    pub disk_used_share: Option<f64>,
    pub disk_total_gb: Option<u64>,
    pub last_deploy: Option<DeployFact>,
    /// Server errors (5xx) in the last full hour, and in each of the 23 hours before it.
    pub errors_last_hour: i64,
    pub errors_before: Vec<i64>,
    /// Versions of embedded migrations the database has not applied.
    pub pending_migrations: Vec<i64>,
    /// What the assistant keeps, the kind that takes the most room first.
    pub assistant_kept: Vec<(String, i64)>,
}

/// Operations findings show on the home strip, in Articles and as the banner on Settings.
const SCREENS: [&str; 3] = ["articles", "home", "settings"];

fn screens() -> Vec<String> {
    SCREENS.iter().map(|screen| (*screen).to_owned()).collect()
}

fn to(label: &str, href: &str) -> Option<Action> {
    Some(Action {
        label: label.to_owned(),
        href: href.to_owned(),
    })
}

/// Restores that were never tried, failed, or have not passed in a month.
pub struct RestoreDrill;

impl Detector<InsightInput> for RestoreDrill {
    fn id(&self) -> &'static str {
        "restore_drill"
    }

    fn describes(&self) -> &'static str {
        "The restore drill failed, stalled, is overdue, or has never run."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let Some(drill) = &input.operations.drill else {
            return Vec::new();
        };
        // With no backup to restore, that is the one thing to fix, and `BackupAge` says it.
        if drill.alert == Alert::NeverProven && input.last_good_backup.is_none() {
            return Vec::new();
        }
        let (severity, headline, days) = match drill.alert {
            Alert::Failing => (
                Severity::Act,
                "The last restore drill failed".to_owned(),
                None,
            ),
            Alert::Stalled => (
                Severity::Warn,
                "A restore drill is waiting for the host".to_owned(),
                None,
            ),
            Alert::Overdue => {
                let days = drill.last_passed_at.map(|at| (now - at).whole_days());
                (
                    Severity::Warn,
                    match days {
                        Some(days) => format!("No restore drill has passed in {days} days"),
                        None => "No restore drill has passed in over a month".to_owned(),
                    },
                    days,
                )
            }
            Alert::NeverProven => (
                Severity::Note,
                "A restore has never been tried".to_owned(),
                None,
            ),
            Alert::Ok | Alert::StaleBackup => return Vec::new(),
        };
        let mut facts = vec![Fact::new(
            "verdict",
            drill.reason.clone(),
            "restore_drills, assessed",
        )];
        if let Some(days) = days {
            facts.push(Fact::new(
                "days since a drill passed",
                days,
                "now() - the newest restore_drills.finished_at where ok",
            ));
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "restore-drill"),
            severity,
            facts,
            headline,
            body: format!(
                "{} A backup nobody has restored is a hope, not a backup.",
                drill.reason
            ),
            action: to("Open backups", "/admin/settings/backup"),
            ask: None,
            surfaces: screens(),
            value: 0.8,
            confidence: 0.95,
            valid_until: None,
        }]
    }
}

/// The disk is filling up.
pub struct DiskSpace;

const DISK_WARN: f64 = 0.80;
const DISK_ACT: f64 = 0.90;

impl Detector<InsightInput> for DiskSpace {
    fn id(&self) -> &'static str {
        "disk_space"
    }

    fn describes(&self) -> &'static str {
        "The disk holding the database is over 80% full."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let Some(share) = input.operations.disk_used_share else {
            return Vec::new();
        };
        if share < DISK_WARN {
            return Vec::new();
        }
        let percent = (share * 100.0).round() as u64;
        let mut facts = vec![Fact::new("disk used, percent", percent, "host disk sample")];
        if let Some(total) = input.operations.disk_total_gb {
            facts.push(Fact::new("disk size, GB", total, "host disk sample"));
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "disk"),
            severity: if share >= DISK_ACT {
                Severity::Act
            } else {
                Severity::Warn
            },
            facts,
            headline: format!("The disk is {percent}% full"),
            body: "A full disk stops the database, and with it every save and every backup."
                .to_owned(),
            action: to("Open the server page", "/admin/analytics/server"),
            ask: None,
            surfaces: screens(),
            value: 0.85,
            confidence: 0.95,
            valid_until: None,
        }]
    }
}

/// The newest deploy did not go through.
pub struct FailedDeploy;

const DEPLOY_RECENT_DAYS: i64 = 3;

impl Detector<InsightInput> for FailedDeploy {
    fn id(&self) -> &'static str {
        "failed_deploy"
    }

    fn describes(&self) -> &'static str {
        "The newest deploy, from the last three days, failed or was rolled back."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let Some(deploy) = &input.operations.last_deploy else {
            return Vec::new();
        };
        if (deploy.ok && !deploy.rolled_back)
            || now - deploy.at > Duration::days(DEPLOY_RECENT_DAYS)
        {
            return Vec::new();
        }
        let short: String = deploy.sha.chars().take(7).collect();
        let (headline, body) = if deploy.rolled_back {
            (
                format!("Deploy {short} was rolled back"),
                "The site is running the version before it.".to_owned(),
            )
        } else {
            (
                format!("Deploy {short} failed"),
                "The site may still be on the version before it.".to_owned(),
            )
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("deploy", &deploy.sha),
            severity: Severity::Act,
            facts: vec![
                Fact::new("commit", short, "deploys.sha"),
                Fact::new(
                    "rolled back",
                    deploy.rolled_back.to_string(),
                    "deploys.rolled_back",
                ),
            ],
            headline,
            body,
            action: to("Open deploys", "/admin/settings/deploy"),
            ask: None,
            surfaces: screens(),
            value: 0.9,
            confidence: 1.0,
            valid_until: None,
        }]
    }
}

/// An hour of server errors far above the usual.
pub struct ErrorSpike;

const ERROR_MIN_HOUR: i64 = 10;
const ERROR_FACTOR: f64 = 4.0;
/// Hours of history a "usual" needs.
const ERROR_MIN_HOURS: usize = 12;

impl Detector<InsightInput> for ErrorSpike {
    fn id(&self) -> &'static str {
        "error_spike"
    }

    fn describes(&self) -> &'static str {
        "The last hour had at least ten server errors and four times the usual."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let facts = &input.operations;
        if facts.errors_before.len() < ERROR_MIN_HOURS || facts.errors_last_hour < ERROR_MIN_HOUR {
            return Vec::new();
        }
        let usual = median(
            &facts
                .errors_before
                .iter()
                .map(|n| *n as f64)
                .collect::<Vec<_>>(),
        );
        if (facts.errors_last_hour as f64) < ERROR_FACTOR * usual.max(1.0) {
            return Vec::new();
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "error-spike"),
            severity: Severity::Act,
            facts: vec![
                Fact::new(
                    "server errors in the last hour",
                    facts.errors_last_hour,
                    "request_logs with status 500 or more",
                ),
                Fact::new(
                    "usual errors an hour",
                    usual.round() as i64,
                    "median of the 23 hours before",
                ),
            ],
            headline: format!("{} server errors in the last hour", facts.errors_last_hour),
            body: format!(
                "That is far above the usual {} an hour.",
                usual.round() as i64
            ),
            action: to("Open the error log", "/admin/analytics/server#errors"),
            ask: None,
            surfaces: screens(),
            value: 0.9,
            confidence: 0.85,
            valid_until: None,
        }]
    }
}

/// A migration shipped with this build that the database has not run.
pub struct PendingMigration;

impl Detector<InsightInput> for PendingMigration {
    fn id(&self) -> &'static str {
        "pending_migration"
    }

    fn describes(&self) -> &'static str {
        "This build carries a migration the database has not applied."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let pending = &input.operations.pending_migrations;
        let Some(first) = pending.first() else {
            return Vec::new();
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "migration"),
            severity: Severity::Warn,
            facts: vec![
                Fact::new(
                    "pending migrations",
                    pending.len() as u64,
                    "embedded migrations not in _sqlx_migrations",
                ),
                Fact::new("first pending version", *first, "migrations/"),
            ],
            headline: format!("{} migrations have not run", pending.len()),
            body: format!(
                "The first is version {first}; the server applies them at start, so a restart is the next step."
            ),
            action: to("Open deploys", "/admin/settings/deploy"),
            ask: None,
            surfaces: screens(),
            value: 0.7,
            confidence: 1.0,
            valid_until: None,
        }]
    }
}

/// What the assistant keeps has grown large.
pub struct AssistantData;

/// Megabytes of the assistant's tables, of a disk of about 40 GB that posts, images and backups share.
const ASSISTANT_DATA_MB: i64 = 500;

impl Detector<InsightInput> for AssistantData {
    fn id(&self) -> &'static str {
        "assistant_data"
    }

    fn describes(&self) -> &'static str {
        "What the assistant keeps takes more than 500 MB."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let kept = &input.operations.assistant_kept;
        let total = kept.iter().map(|(_, bytes)| bytes).sum::<i64>() / 1_000_000;
        let Some((largest, bytes)) = kept.first().filter(|_| total >= ASSISTANT_DATA_MB) else {
            return Vec::new();
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "assistant-data"),
            severity: Severity::Note,
            facts: vec![
                Fact::new("size, MB", total, "pg_total_relation_size"),
                Fact::new("the largest part", largest.clone(), "pg_total_relation_size"),
                Fact::new("its size, MB", bytes / 1_000_000, "pg_total_relation_size"),
            ],
            headline: format!("The assistant keeps {total} MB"),
            body: "Keep the steps of its answers for fewer days, or delete them now. The answers stay."
                .to_owned(),
            action: to("See what it keeps", "/admin/settings/ai?tab=data"),
            ask: None,
            surfaces: screens(),
            value: 0.4,
            confidence: 1.0,
            valid_until: None,
        }]
    }
}

/// The operations detectors, in the order the settings screen lists them.
pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![
        Box::new(RestoreDrill),
        Box::new(DiskSpace),
        Box::new(FailedDeploy),
        Box::new(ErrorSpike),
        Box::new(PendingMigration),
        Box::new(AssistantData),
    ]
}

/// Reads the drill verdict, the disk, the newest deploy, the hourly error counts and the pending migrations.
pub async fn gather(
    pool: &PgPool,
    metrics: &SystemMetrics,
    now: OffsetDateTime,
) -> Result<OperationsFacts, AppError> {
    let drill = crate::infra::restore_drill::status(pool, now).await?;
    let sample = metrics.current().await;
    let disk = sample.as_ref().map(|sample| match sample.data_disk {
        Some(disk) => (disk.used_bytes, disk.total_bytes),
        None => (sample.disk_used_bytes, sample.disk_total_bytes),
    });
    let deploy: Option<(String, OffsetDateTime, bool, bool)> = sqlx::query_as(
        "select sha, finished_at, ok, rolled_back from deploys order by started_at desc limit 1",
    )
    .fetch_optional(pool)
    .await?;
    let hours: Vec<(i64, i64)> = sqlx::query_as(
        "select floor(extract(epoch from $1::timestamptz - date_trunc('hour', occurred_at)) / 3600)::int8 as hours_ago, \
                count(*)::int8 \
         from request_logs where status >= 500 and occurred_at >= date_trunc('hour', $1::timestamptz) - interval '24 hours' \
           and occurred_at < date_trunc('hour', $1::timestamptz) \
         group by 1",
    )
    .bind(now)
    .fetch_all(pool)
    .await?;
    // Hour 1 is the last full hour; hours with no errors are absent from the rows and count as zero.
    let mut by_hour = [0i64; 24];
    for (ago, count) in hours {
        if let Some(slot) = usize::try_from(ago - 1).ok().filter(|slot| *slot < 24) {
            by_hour[slot] = count;
        }
    }
    let applied: Vec<i64> =
        sqlx::query_scalar("select version from _sqlx_migrations where success")
            .fetch_all(pool)
            .await?;
    let pending_migrations = sqlx::migrate!("./migrations")
        .iter()
        .map(|migration| migration.version)
        .filter(|version| !applied.contains(version))
        .collect();
    Ok(OperationsFacts {
        drill: Some(DrillFact {
            alert: drill.alert,
            reason: drill.reason,
            last_passed_at: drill.last_passed_at,
        }),
        disk_used_share: disk
            .filter(|(_, total)| *total > 0)
            .map(|(used, total)| used as f64 / total as f64),
        disk_total_gb: disk.map(|(_, total)| total / 1_000_000_000),
        last_deploy: deploy.map(|(sha, at, ok, rolled_back)| DeployFact {
            sha,
            at,
            ok,
            rolled_back,
        }),
        errors_last_hour: by_hour[0],
        errors_before: by_hour[1..].to_vec(),
        pending_migrations,
        assistant_kept: crate::infra::agent::keeping::kept(pool)
            .await?
            .into_iter()
            .map(|kept| (kept.kind, kept.bytes))
            .collect(),
    })
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;

    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn with(facts: OperationsFacts) -> InsightInput {
        InsightInput {
            operations: facts,
            ..InsightInput::default()
        }
    }

    fn drill(alert: Alert, reason: &str) -> OperationsFacts {
        OperationsFacts {
            drill: Some(DrillFact {
                alert,
                reason: reason.to_owned(),
                last_passed_at: Some(NOW - Duration::days(41)),
            }),
            ..OperationsFacts::default()
        }
    }

    #[test]
    fn the_assistants_data_is_named_once_it_is_large_with_the_part_that_takes_the_most() {
        let keeps = |megabytes: i64| OperationsFacts {
            assistant_kept: vec![
                ("runs".to_owned(), megabytes * 1_000_000),
                ("conversations".to_owned(), 100_000_000),
            ],
            ..OperationsFacts::default()
        };
        assert!(AssistantData.detect(&with(keeps(399)), NOW).is_empty());
        let found = AssistantData.detect(&with(keeps(700)), NOW);
        assert_eq!(found[0].headline, "The assistant keeps 800 MB");
    }

    #[test]
    fn a_restore_never_tried_is_raised_only_once_there_is_a_backup_to_restore() {
        let mut data = with(drill(
            Alert::NeverProven,
            "No restore drill has finished yet.",
        ));
        assert!(RestoreDrill.detect(&data, NOW).is_empty());
        data.last_good_backup = Some(NOW);
        assert_eq!(
            RestoreDrill.detect(&data, NOW)[0].headline,
            "A restore has never been tried"
        );
    }

    #[test]
    fn a_failed_or_overdue_drill_is_raised_and_a_healthy_one_is_not() {
        let failing = RestoreDrill.detect(
            &with(drill(Alert::Failing, "The content drill failed.")),
            NOW,
        );
        assert_eq!(failing[0].severity, Severity::Act);
        let overdue = RestoreDrill.detect(
            &with(drill(Alert::Overdue, "None has passed this month.")),
            NOW,
        );
        assert_eq!(
            overdue[0].headline,
            "No restore drill has passed in 41 days"
        );
        assert!(
            RestoreDrill
                .detect(&with(drill(Alert::Ok, "Fine.")), NOW)
                .is_empty()
        );
        assert!(
            RestoreDrill
                .detect(&with(drill(Alert::StaleBackup, "Old.")), NOW)
                .is_empty()
        );
    }

    #[test]
    fn the_disk_is_quiet_until_four_fifths_full() {
        let share = |used| OperationsFacts {
            disk_used_share: Some(used),
            disk_total_gb: Some(80),
            ..OperationsFacts::default()
        };
        assert!(DiskSpace.detect(&with(share(0.79)), NOW).is_empty());
        assert_eq!(
            DiskSpace.detect(&with(share(0.84)), NOW)[0].severity,
            Severity::Warn
        );
        assert_eq!(
            DiskSpace.detect(&with(share(0.93)), NOW)[0].headline,
            "The disk is 93% full"
        );
    }

    #[test]
    fn only_a_recent_failed_or_rolled_back_deploy_counts() {
        let deploy = |ok, rolled_back, days| OperationsFacts {
            last_deploy: Some(DeployFact {
                sha: "abcdef1234".into(),
                at: NOW - Duration::days(days),
                ok,
                rolled_back,
            }),
            ..OperationsFacts::default()
        };
        assert_eq!(
            FailedDeploy.detect(&with(deploy(false, false, 1)), NOW)[0].headline,
            "Deploy abcdef1 failed"
        );
        assert_eq!(
            FailedDeploy.detect(&with(deploy(true, true, 1)), NOW)[0].headline,
            "Deploy abcdef1 was rolled back"
        );
        assert!(
            FailedDeploy
                .detect(&with(deploy(true, false, 1)), NOW)
                .is_empty()
        );
        assert!(
            FailedDeploy
                .detect(&with(deploy(false, false, 10)), NOW)
                .is_empty()
        );
    }

    #[test]
    fn an_error_hour_needs_a_floor_and_a_multiple_of_the_usual() {
        let hours = |last, usual: i64| OperationsFacts {
            errors_last_hour: last,
            errors_before: vec![usual; 23],
            ..OperationsFacts::default()
        };
        assert_eq!(
            ErrorSpike.detect(&with(hours(40, 2)), NOW)[0].headline,
            "40 server errors in the last hour"
        );
        assert!(ErrorSpike.detect(&with(hours(40, 20)), NOW).is_empty());
        assert!(ErrorSpike.detect(&with(hours(6, 0)), NOW).is_empty());
        let short = OperationsFacts {
            errors_last_hour: 50,
            errors_before: vec![0; 3],
            ..OperationsFacts::default()
        };
        assert!(ErrorSpike.detect(&with(short), NOW).is_empty());
    }

    #[test]
    fn a_pending_migration_names_its_version() {
        let facts = OperationsFacts {
            pending_migrations: vec![106, 107],
            ..OperationsFacts::default()
        };
        let found = PendingMigration.detect(&with(facts), NOW);
        assert_eq!(found[0].headline, "2 migrations have not run");
        assert!(found[0].body.contains("106"));
    }

    #[test]
    fn every_sentence_uses_only_numbers_and_names_its_facts_contain() {
        let mut facts = drill(Alert::Overdue, "None has passed this month.");
        facts.disk_used_share = Some(0.91);
        facts.disk_total_gb = Some(80);
        facts.last_deploy = Some(DeployFact {
            sha: "abcdef1234".into(),
            at: NOW - Duration::days(1),
            ok: false,
            rolled_back: false,
        });
        facts.errors_last_hour = 40;
        facts.errors_before = vec![2; 23];
        facts.pending_migrations = vec![106];
        let data = with(facts);
        for detector in detectors() {
            for finding in detector.detect(&data, NOW) {
                for text in [&finding.headline, &finding.body] {
                    assert!(
                        agent_insights::verify(text, &finding.facts),
                        "{}: {text}",
                        detector.id()
                    );
                }
            }
        }
    }
}
