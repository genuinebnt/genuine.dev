//! The checks a saved routine may run (docs/AGENT-PLAN.md §45, `check` step and the state trigger): fixed questions put to
//! the site's own data. They read and count; they use no model, spend nothing and change nothing, which is also why a dry
//! run may run them for real.

use std::collections::{BTreeMap, BTreeSet};

use agent_workflow::{CheckInfo, CheckResult};
use sqlx::PgPool;

use crate::error::AppError;

/// What the app says one of its checks is.
pub struct CheckDef {
    pub name: &'static str,
    /// The numbers it finds.
    pub facts: &'static [&'static str],
    /// The numbers it takes, with the value used when a step leaves one out.
    pub args: &'static [(&'static str, i64)],
    /// Whether it finds a list of documents a map can walk.
    pub lists_items: bool,
}

pub const DRAFTS_STALE: &str = "drafts.stale";
pub const DRAFTS_RECENT: &str = "drafts.recent";
pub const COMMENTS_NEW: &str = "comments.new";
pub const INSIGHTS_OPEN: &str = "insights.open";

/// Every check, by name.
pub const CHECKS: &[CheckDef] = &[
    CheckDef {
        name: DRAFTS_STALE,
        facts: &["count", "oldest_days"],
        args: &[("days", 14)],
        lists_items: true,
    },
    CheckDef {
        name: DRAFTS_RECENT,
        facts: &["count"],
        args: &[("limit", 1)],
        lists_items: true,
    },
    CheckDef {
        name: COMMENTS_NEW,
        facts: &["count"],
        args: &[("days", 7)],
        lists_items: false,
    },
    CheckDef {
        name: INSIGHTS_OPEN,
        facts: &["count", "act", "warn"],
        args: &[],
        lists_items: false,
    },
];

/// What a definition is checked against.
pub fn infos() -> BTreeMap<String, CheckInfo> {
    CHECKS
        .iter()
        .map(|def| {
            (
                def.name.to_owned(),
                CheckInfo {
                    facts: def.facts.iter().map(|name| (*name).to_owned()).collect(),
                    args: def
                        .args
                        .iter()
                        .map(|(name, _)| (*name).to_owned())
                        .collect::<BTreeSet<_>>(),
                    lists_items: def.lists_items,
                },
            )
        })
        .collect()
}

fn arg(args: &BTreeMap<String, i64>, name: &str, default: i64, most: i64) -> i64 {
    args.get(name).copied().unwrap_or(default).clamp(1, most)
}

/// Runs the check `name`. A name the app does not have is an error: a saved definition was checked, so it means the app
/// changed under it.
pub async fn run(
    pool: &PgPool,
    name: &str,
    args: &BTreeMap<String, i64>,
) -> Result<CheckResult, AppError> {
    match name {
        DRAFTS_STALE => stale_drafts(pool, arg(args, "days", 14, 365)).await,
        DRAFTS_RECENT => recent_drafts(pool, arg(args, "limit", 1, 5)).await,
        COMMENTS_NEW => new_comments(pool, arg(args, "days", 7, 90)).await,
        INSIGHTS_OPEN => open_insights(pool).await,
        other => Err(AppError::Validation(format!(
            "there is no check called `{other}`"
        ))),
    }
}

fn listed(rows: &[(String, String)]) -> String {
    rows.iter()
        .take(5)
        .map(|(slug, title)| format!("{title} ({slug})"))
        .collect::<Vec<_>>()
        .join(", ")
}

async fn stale_drafts(pool: &PgPool, days: i64) -> Result<CheckResult, AppError> {
    let rows: Vec<(String, String, i64)> = sqlx::query_as(
        "select slug, title, extract(day from now() - updated_at)::bigint from documents \
         where status = 'draft' and updated_at < now() - make_interval(days => $1::int) \
         order by updated_at limit 20",
    )
    .bind(i32::try_from(days).unwrap_or(14))
    .fetch_all(pool)
    .await?;
    let oldest = rows.first().map_or(0, |row| row.2);
    let named: Vec<(String, String)> = rows.iter().map(|r| (r.0.clone(), r.1.clone())).collect();
    Ok(CheckResult {
        summary: if rows.is_empty() {
            format!("No draft has been untouched for {days} days.")
        } else {
            format!(
                "{} draft(s) untouched for {days} days or more, the oldest for {oldest}: {}.",
                rows.len(),
                listed(&named)
            )
        },
        facts: [
            ("count".to_owned(), rows.len() as i64),
            ("oldest_days".to_owned(), oldest),
        ]
        .into(),
        items: rows.into_iter().map(|row| row.0).collect(),
    })
}

async fn recent_drafts(pool: &PgPool, limit: i64) -> Result<CheckResult, AppError> {
    let rows: Vec<(String, String)> = sqlx::query_as(
        "select slug, title from documents where status = 'draft' order by updated_at desc limit $1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(CheckResult {
        summary: if rows.is_empty() {
            "There is no draft.".to_owned()
        } else {
            format!("The draft(s) you last worked on: {}.", listed(&rows))
        },
        facts: [("count".to_owned(), rows.len() as i64)].into(),
        items: rows.into_iter().map(|row| row.0).collect(),
    })
}

async fn new_comments(pool: &PgPool, days: i64) -> Result<CheckResult, AppError> {
    let count: i64 = sqlx::query_scalar(
        "select count(*) from comment_tally where posted_at > now() - make_interval(days => $1::int)",
    )
    .bind(i32::try_from(days).unwrap_or(7))
    .fetch_one(pool)
    .await?;
    Ok(CheckResult {
        summary: format!("{count} comment(s) in the last {days} days."),
        facts: [("count".to_owned(), count)].into(),
        items: Vec::new(),
    })
}

async fn open_insights(pool: &PgPool) -> Result<CheckResult, AppError> {
    let (count, act, warn): (i64, i64, i64) = sqlx::query_as(
        "select count(*), count(*) filter (where severity = 'act'), count(*) filter (where severity = 'warn') \
         from insights where state in ('new', 'seen')",
    )
    .fetch_one(pool)
    .await?;
    Ok(CheckResult {
        summary: format!(
            "{count} open insight(s): {act} need action, {warn} are worth doing soon."
        ),
        facts: [
            ("count".to_owned(), count),
            ("act".to_owned(), act),
            ("warn".to_owned(), warn),
        ]
        .into(),
        items: Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_check_has_a_unique_name_and_a_default_for_each_number_it_takes() {
        let names: BTreeSet<&str> = CHECKS.iter().map(|def| def.name).collect();

        assert_eq!(names.len(), CHECKS.len());
        assert!(CHECKS.iter().all(|def| !def.facts.is_empty()));
        assert_eq!(infos().len(), CHECKS.len());
    }

    #[test]
    fn a_number_a_step_gives_is_kept_inside_its_range() {
        let args: BTreeMap<String, i64> = [("days".to_owned(), 9_999)].into();

        assert_eq!(arg(&args, "days", 14, 365), 365);
        assert_eq!(arg(&BTreeMap::new(), "days", 14, 365), 14);
        assert_eq!(arg(&[("days".to_owned(), -3)].into(), "days", 14, 365), 1);
    }
}
