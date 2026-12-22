//! The screenshot reviewer's findings, kept across runs (docs/redesign AgentScreens, docs/AGENT-PLAN.md §55).
//!
//! The reviewer is `npm run review` in `frontend/parity/review`; it writes a report grouped by root cause and can upload it here.
//! This module stores a run, decides what is new, still open, fixed or back (`agent_pack::screens::reconcile`), and keeps the
//! owner's "not a bug". Nothing here looks at a page.

use std::collections::{BTreeMap, BTreeSet};

use agent_pack::screens::{self, Change, Known, Status};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::{FromRow, PgPool};

use crate::error::AppError;

/// The most groups and cells one upload may carry.
const MAX_GROUPS: usize = 2_000;
const MAX_CELLS: usize = 5_000;

/// What the reviewer says about the run.
#[derive(Debug, Deserialize)]
pub struct RunInfo {
    #[serde(with = "time::serde::rfc3339")]
    pub at: time::OffsetDateTime,
    pub target: String,
    pub pages: i32,
    #[serde(default)]
    pub widths: Vec<i32>,
    #[serde(default)]
    pub themes: Vec<String>,
    #[serde(default)]
    pub skipped: Vec<String>,
    /// Every cell the run looked at, as `screen · theme · width`.
    #[serde(default)]
    pub cells: Vec<String>,
}

/// One root cause the run found.
#[derive(Debug, Deserialize)]
pub struct Group {
    pub cause: String,
    pub detector: String,
    pub severity: String,
    pub message: String,
    #[serde(default)]
    pub selector: Option<String>,
    #[serde(default)]
    pub count: i32,
    #[serde(default)]
    pub screens: Vec<String>,
    #[serde(default)]
    pub examples: Vec<Value>,
}

/// The reviewer's `findings.json`, as far as this page needs it.
#[derive(Debug, Deserialize)]
pub struct Report {
    pub run: RunInfo,
    pub groups: Vec<Group>,
}

/// What an upload changed.
#[derive(Debug, Default, Serialize, PartialEq, Eq)]
pub struct Outcome {
    pub run_id: i64,
    pub new: usize,
    pub seen: usize,
    pub reopened: usize,
    pub fixed: usize,
}

fn check(report: &Report) -> Result<(), AppError> {
    if report.groups.len() > MAX_GROUPS || report.run.cells.len() > MAX_CELLS {
        return Err(AppError::Validation(
            "the report is larger than one upload may be".to_owned(),
        ));
    }
    let bad = report.groups.iter().find(|group| {
        !matches!(group.severity.as_str(), "error" | "warn" | "info") || group.cause.is_empty()
    });
    if let Some(group) = bad {
        return Err(AppError::Validation(format!(
            "finding {:?} has no cause or an unknown severity",
            group.cause
        )));
    }
    Ok(())
}

#[derive(FromRow)]
struct StoredRow {
    cause: String,
    status: String,
    cells: Vec<String>,
}

fn status_of(text: &str) -> Status {
    match text {
        "fixed" => Status::Fixed,
        "not_a_bug" => Status::NotABug,
        _ => Status::Open,
    }
}

/// Stores a run and updates every finding it speaks to.
pub async fn ingest(pool: &PgPool, report: &Report) -> Result<Outcome, AppError> {
    check(report)?;
    let mut tx = pool.begin().await?;
    let run_id: i64 = sqlx::query_scalar(
        "insert into screen_runs (ran_at, target, pages, widths, themes, skipped, cells) \
         values ($1, $2, $3, $4, $5, $6, $7) returning id",
    )
    .bind(report.run.at)
    .bind(&report.run.target)
    .bind(report.run.pages)
    .bind(&report.run.widths)
    .bind(&report.run.themes)
    .bind(&report.run.skipped)
    .bind(&report.run.cells)
    .fetch_one(&mut *tx)
    .await?;

    let stored: Vec<StoredRow> = sqlx::query_as("select cause, status, cells from screen_findings")
        .fetch_all(&mut *tx)
        .await?;
    let known: Vec<Known> = stored
        .iter()
        .map(|row| Known {
            cause: row.cause.clone(),
            status: status_of(&row.status),
            cells: row.cells.clone(),
        })
        .collect();
    let reported: BTreeSet<String> = report.groups.iter().map(|g| g.cause.clone()).collect();
    let covered: BTreeSet<String> = report.run.cells.iter().cloned().collect();
    let changes: BTreeMap<String, Change> = screens::reconcile(&known, &reported, &covered)
        .into_iter()
        .collect();

    let mut outcome = Outcome {
        run_id,
        ..Outcome::default()
    };
    let mut written = BTreeSet::new();
    for group in &report.groups {
        if !written.insert(group.cause.clone()) {
            continue;
        }
        let example = group.examples.first().cloned().unwrap_or(Value::Null);
        match changes.get(&group.cause) {
            None => {
                sqlx::query(
                    "insert into screen_findings (cause, detector, severity, message, selector, cells, occurrences, example, first_run, last_run) \
                     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)",
                )
                .bind(&group.cause)
                .bind(&group.detector)
                .bind(&group.severity)
                .bind(&group.message)
                .bind(&group.selector)
                .bind(&group.screens)
                .bind(group.count.max(1))
                .bind(&example)
                .bind(run_id)
                .execute(&mut *tx)
                .await?;
                outcome.new += 1;
            }
            Some(change) => {
                let reopen = *change == Change::Reopen;
                sqlx::query(
                    "update screen_findings set detector = $2, severity = $3, message = $4, selector = $5, cells = $6, \
                     occurrences = $7, example = $8, last_run = $9, \
                     status = case when $10 then 'open' else status end, \
                     changed_at = case when $10 then now() else changed_at end where cause = $1",
                )
                .bind(&group.cause)
                .bind(&group.detector)
                .bind(&group.severity)
                .bind(&group.message)
                .bind(&group.selector)
                .bind(&group.screens)
                .bind(group.count.max(1))
                .bind(&example)
                .bind(run_id)
                .bind(reopen)
                .execute(&mut *tx)
                .await?;
                if reopen {
                    outcome.reopened += 1;
                } else {
                    outcome.seen += 1;
                }
            }
        }
    }
    for (cause, change) in &changes {
        if *change == Change::Fix {
            sqlx::query(
                "update screen_findings set status = 'fixed', changed_at = now() where cause = $1",
            )
            .bind(cause)
            .execute(&mut *tx)
            .await?;
            outcome.fixed += 1;
        }
    }
    tx.commit().await?;
    Ok(outcome)
}

/// One finding as the page shows it.
#[derive(Debug, Serialize, FromRow)]
pub struct Finding {
    pub cause: String,
    pub detector: String,
    pub severity: String,
    pub message: String,
    pub selector: Option<String>,
    pub cells: Vec<String>,
    pub occurrences: i32,
    pub example: Value,
    pub status: String,
    pub first_run: i64,
    pub last_run: i64,
}

/// The last run, as the page's header shows it.
#[derive(Debug, Serialize, FromRow)]
pub struct LastRun {
    pub id: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub ran_at: time::OffsetDateTime,
    pub target: String,
    pub pages: i32,
    pub widths: Vec<i32>,
    pub themes: Vec<String>,
    pub skipped: Vec<String>,
}

/// Open findings of one screen, by severity.
#[derive(Debug, Default, Serialize, PartialEq, Eq)]
pub struct ScreenRow {
    pub screen: String,
    pub error: usize,
    pub warn: usize,
    pub info: usize,
}

/// Everything the Screens page reads.
#[derive(Debug, Serialize)]
pub struct Overview {
    pub last_run: Option<LastRun>,
    pub findings: Vec<Finding>,
    pub screens: Vec<ScreenRow>,
}

/// Open findings counted per screen; a screen the last run looked at and found nothing on is listed with zeros.
pub fn screen_rows(findings: &[Finding], looked_at: &[String]) -> Vec<ScreenRow> {
    let mut rows: BTreeMap<String, ScreenRow> = looked_at
        .iter()
        .map(|cell| screens::screen_of(cell).to_owned())
        .map(|screen| {
            (
                screen.clone(),
                ScreenRow {
                    screen,
                    ..ScreenRow::default()
                },
            )
        })
        .collect();
    for finding in findings.iter().filter(|finding| finding.status == "open") {
        let on: BTreeSet<&str> = finding
            .cells
            .iter()
            .map(|cell| screens::screen_of(cell))
            .collect();
        for screen in on {
            let row = rows.entry(screen.to_owned()).or_insert_with(|| ScreenRow {
                screen: screen.to_owned(),
                ..ScreenRow::default()
            });
            match finding.severity.as_str() {
                "error" => row.error += 1,
                "warn" => row.warn += 1,
                _ => row.info += 1,
            }
        }
    }
    let mut rows: Vec<ScreenRow> = rows.into_values().collect();
    rows.sort_by(|a, b| {
        (b.error, b.warn, b.info)
            .cmp(&(a.error, a.warn, a.info))
            .then(a.screen.cmp(&b.screen))
    });
    rows
}

/// The last run and every finding, worst first.
pub async fn overview(pool: &PgPool) -> Result<Overview, AppError> {
    let last_run: Option<LastRun> = sqlx::query_as(
        "select id, ran_at, target, pages, widths, themes, skipped from screen_runs order by id desc limit 1",
    )
    .fetch_optional(pool)
    .await?;
    let findings: Vec<Finding> = sqlx::query_as(
        "select cause, detector, severity, message, selector, cells, occurrences, example, status, first_run, last_run \
         from screen_findings \
         order by case severity when 'error' then 0 when 'warn' then 1 else 2 end, occurrences desc, cause",
    )
    .fetch_all(pool)
    .await?;
    let looked_at: Vec<String> = match &last_run {
        Some(run) => {
            sqlx::query_scalar("select cells from screen_runs where id = $1")
                .bind(run.id)
                .fetch_one(pool)
                .await?
        }
        None => Vec::new(),
    };
    let screens = screen_rows(&findings, &looked_at);
    Ok(Overview {
        last_run,
        findings,
        screens,
    })
}

/// Marks a finding "not a bug", or opens it again. Fixed is only ever set by a run.
pub async fn set_dismissed(pool: &PgPool, cause: &str, dismissed: bool) -> Result<bool, AppError> {
    let result = sqlx::query(
        "update screen_findings set status = $2, changed_at = now() where cause = $1 and status <> 'fixed'",
    )
    .bind(cause)
    .bind(if dismissed { "not_a_bug" } else { "open" })
    .execute(pool)
    .await?;
    Ok(result.rows_affected() > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn finding(severity: &str, status: &str, cells: &[&str]) -> Finding {
        Finding {
            cause: "c".into(),
            detector: "d".into(),
            severity: severity.into(),
            message: "m".into(),
            selector: None,
            cells: cells.iter().map(|c| (*c).to_owned()).collect(),
            occurrences: 1,
            example: Value::Null,
            status: status.into(),
            first_run: 1,
            last_run: 1,
        }
    }

    #[test]
    fn each_screen_counts_a_finding_once_however_many_cells_it_shows_on() {
        let rows = screen_rows(
            &[finding(
                "error",
                "open",
                &[
                    "Home · dark · 390",
                    "Home · light · 390",
                    "Editor · dark · 390",
                ],
            )],
            &["Home · dark · 390".into(), "Quiet · dark · 390".into()],
        );
        let by_name: BTreeMap<&str, &ScreenRow> =
            rows.iter().map(|row| (row.screen.as_str(), row)).collect();
        assert_eq!(by_name["Home"].error, 1);
        assert_eq!(by_name["Editor"].error, 1);
        assert_eq!(
            by_name["Quiet"].error, 0,
            "a screen with nothing found still appears"
        );
    }

    #[test]
    fn fixed_and_dismissed_findings_are_not_counted() {
        let rows = screen_rows(
            &[
                finding("error", "fixed", &["Home · dark · 390"]),
                finding("warn", "not_a_bug", &["Home · dark · 390"]),
            ],
            &[],
        );
        assert!(rows.is_empty());
    }

    #[test]
    fn an_unknown_severity_is_refused_before_anything_is_stored() {
        let report = Report {
            run: RunInfo {
                at: time::OffsetDateTime::UNIX_EPOCH,
                target: "app".into(),
                pages: 1,
                widths: vec![],
                themes: vec![],
                skipped: vec![],
                cells: vec![],
            },
            groups: vec![Group {
                cause: "x".into(),
                detector: "d".into(),
                severity: "loud".into(),
                message: "m".into(),
                selector: None,
                count: 1,
                screens: vec![],
                examples: vec![],
            }],
        };
        assert!(check(&report).is_err());
    }
}
