//! How long the assistant's run logs are kept (docs/AGENT-PLAN.md §49, §62 A8). A finished run keeps its row in
//! `agent_runs` (who, when, how it ended); its step log, which holds what was asked and answered, is deleted once it is
//! older than the keep time. This matters most for guests, whose questions are otherwise stored with no end date. A run's
//! own row (the summary) goes a year after it ended. The same daily job deletes memories that have been in the Trash for 30
//! days (`memory_cleanup`).

use sqlx::PgPool;

use super::stores::Stores;
use crate::error::AppError;
use crate::infra::jobs::{JobOutcome, counted};

/// Days a finished run's step log is kept unless the owner chose another number (`keeping`).
pub const KEEP_DAYS: i32 = 30;

/// Days a finished run's summary row is kept (plan §49: full detail 30 days, summaries 12 months).
pub const KEEP_SUMMARY_DAYS: i32 = 365;

/// Days a record of which memory a run was shown is kept.
const RECALL_KEEP_DAYS: i32 = 90;

/// Deletes the step log of every run that is over and older than `keep_days`, and returns how many steps went.
///
/// A run still marked `running` is left alone, because a restart may carry it on; the exception is a run from before the
/// run index existed (no audience), which nothing will ever resume.
pub async fn trim_step_logs(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_run_steps steps
         using agent_runs runs
         where steps.run_id = runs.id
           and coalesce(runs.ended_at, runs.created_at) < now() - make_interval(days => $1)
           and (runs.state <> 'running' or runs.audience is null)",
    )
    .bind(keep_days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// Deletes what tools said during runs once it is older than `keep_days`, with the step logs it belongs to. A run still going
/// keeps its own.
pub async fn trim_frames(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_run_frames frames
         where frames.at < now() - make_interval(days => $1)
           and not exists (select 1 from agent_runs runs where runs.id = frames.run_id and runs.state = 'running'
                                                           and runs.audience is not null)",
    )
    .bind(keep_days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// Deletes the artifacts (results too long to show the model) made more than `keep_days` ago by runs that are over. A run
/// still going keeps its own, however old, so a long run can read back what it stored.
pub async fn trim_artifacts(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_artifacts artifacts
         where artifacts.created_at < now() - make_interval(days => $1)
           and not exists (select 1 from agent_runs runs where runs.id = artifacts.run_id and runs.state = 'running'
                                                           and runs.audience is not null)",
    )
    .bind(keep_days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// Deletes the notes of which skills runs were given once they are older than `keep_days`.
pub async fn trim_skill_notes(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_run_skills where first_loaded_at < now() - make_interval(days => $1)",
    )
    .bind(keep_days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// Deletes the row of every run that ended more than `keep_days` ago and whose step log is already gone, and returns how many
/// went. A run that another run names as its parent stays until that child goes, so a child never points at nothing, and so does
/// one a test case was drafted from.
pub async fn trim_summaries(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_runs runs
         where runs.state <> 'running'
           and coalesce(runs.ended_at, runs.created_at) < now() - make_interval(days => $1)
           and not exists (select 1 from agent_run_steps steps where steps.run_id = runs.id)
           and not exists (select 1 from agent_runs child where child.parent_run_id = runs.id)
           and not exists (select 1 from agent_eval_cases test where test.source_run = runs.id)",
    )
    .bind(keep_days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// Forgets which runs were shown which note, past its keep time; the counts on the notes stay.
async fn trim_recalls(stores: &Stores) -> Result<u64, AppError> {
    let before = super::threads::days_ago(RECALL_KEEP_DAYS);
    Ok(stores.memories.remove_recalls(before).await?)
}

/// One step of the daily job. The steps fail with errors of different kinds, and only the words are logged.
fn swept<E: std::fmt::Display>(
    what: &'static str,
    outcome: Result<u64, E>,
) -> (&'static str, Result<u64, String>) {
    (what, outcome.map_err(|error| error.to_string()))
}

/// The daily job: shrinks the action journal and deletes what the assistants left behind once its keep time is over (step
/// logs, tool notes, artifacts, run summaries, trashed memories, deleted conversations, read events). One that fails does
/// not stop the others.
pub async fn clear_old(pool: &PgPool, stores: &Stores) -> JobOutcome {
    let journal_days = crate::infra::ai_usage::load_features(pool)
        .await
        .journal_keep_days;
    let keeping = super::keeping::load(pool).await?;
    let detail_days = keeping.run_detail_days;
    let cleared = [
        swept(
            "the action journal",
            super::journal::compact(pool, journal_days).await,
        ),
        swept("run logs", trim_step_logs(pool, detail_days).await),
        swept("tool notes", trim_frames(pool, detail_days).await),
        swept("skill notes", trim_skill_notes(pool, detail_days).await),
        swept("artifacts", trim_artifacts(pool, detail_days).await),
        swept(
            "run summaries",
            trim_summaries(pool, KEEP_SUMMARY_DAYS).await,
        ),
        swept(
            "trashed memories",
            super::memory_cleanup::purge_trashed(stores, super::memory_cleanup::TRASH_DAYS).await,
        ),
        swept(
            "cleared conversations",
            super::thread_clear::purge(pool, stores).await,
        ),
        swept(
            "old conversations",
            match keeping.conversation_months {
                Some(months) => super::keeping::retire_conversations(pool, months).await,
                None => Ok(0),
            },
        ),
        swept(
            "deleted conversations",
            super::threads::purge_deleted(stores, super::threads::DELETED_KEEP_DAYS).await,
        ),
        swept(
            "files no message has",
            super::files::trim_unsent(pool, super::files::UNSENT_KEEP_DAYS).await,
        ),
        swept(
            "answers for readers",
            super::guest_answers::purge(pool).await,
        ),
        swept(
            "events",
            crate::infra::events::trim(pool, crate::infra::events::KEEP_DAYS).await,
        ),
        swept(
            "AI requests",
            crate::infra::ai_usage::keep::trim(&*stores.usage).await,
        ),
        swept("memory recalls", trim_recalls(stores).await),
    ];
    let mut rows = 0;
    let mut failed = Vec::new();
    for (what, result) in cleared {
        match result {
            Ok(deleted) => rows += deleted,
            Err(error) => failed.push(format!("{what}: {error}")),
        }
    }
    if !failed.is_empty() {
        return Err(AppError::Validation(failed.join("; ")));
    }
    Ok(match rows {
        0 => "nothing past its keep time".to_owned(),
        _ => format!("{} cleared", counted(rows as usize, "old row", "old rows")),
    })
}
