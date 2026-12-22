//! How long the assistant's run logs are kept (docs/AGENT-PLAN.md §49, §62 A8). A finished run keeps its row in
//! `agent_runs` (who, when, how it ended); its step log, which holds what was asked and answered, is deleted once it is
//! older than the keep time. This matters most for guests, whose questions are otherwise stored with no end date. A run's
//! own row (the summary) goes a year after it ended. The same daily job deletes memories that have been in the Trash for 30
//! days (`memory_cleanup`).

use std::time::Duration;

use sqlx::PgPool;

/// Days a finished run's step log is kept. The plan makes this a setting on the Data and privacy page; until that
/// screen is drawn it is fixed here.
pub const KEEP_DAYS: i32 = 30;

/// Days a finished run's summary row is kept (plan §49: full detail 30 days, summaries 12 months).
pub const KEEP_SUMMARY_DAYS: i32 = 365;

/// Days a record of which memory a run was shown is kept.
const RECALL_KEEP_DAYS: i32 = 90;
const TRIM_EVERY: Duration = Duration::from_secs(24 * 60 * 60);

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

/// Deletes what tools said during runs once it is older than `keep_days`, with the step logs it belongs to.
pub async fn trim_frames(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(
        sqlx::query("delete from agent_run_frames where at < now() - make_interval(days => $1)")
            .bind(keep_days)
            .execute(pool)
            .await?
            .rows_affected(),
    )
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
/// went. A run that another run names as its parent stays until that child goes, so a child never points at nothing.
pub async fn trim_summaries(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_runs runs
         where runs.state <> 'running'
           and coalesce(runs.ended_at, runs.created_at) < now() - make_interval(days => $1)
           and not exists (select 1 from agent_run_steps steps where steps.run_id = runs.id)
           and not exists (select 1 from agent_runs child where child.parent_run_id = runs.id)",
    )
    .bind(keep_days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// Starts the daily job that trims old step logs, then old run summaries, then purges the memory Trash.
pub fn spawn_trimming(pool: PgPool) {
    tokio::spawn(async move {
        // Not at the very start: a deploy restarts the server, and the first minute is busy enough.
        tokio::time::sleep(Duration::from_secs(120)).await;
        loop {
            match trim_step_logs(&pool, KEEP_DAYS).await {
                Ok(0) => {}
                Ok(steps) => {
                    tracing::info!(
                        steps,
                        keep_days = KEEP_DAYS,
                        "old assistant run logs were deleted"
                    );
                }
                Err(error) => tracing::warn!(%error, "old assistant run logs could not be deleted"),
            }
            if let Err(error) = trim_frames(&pool, KEEP_DAYS).await {
                tracing::warn!(%error, "old notes of what tools said during runs could not be deleted");
            }
            if let Err(error) = trim_skill_notes(&pool, KEEP_DAYS).await {
                tracing::warn!(%error, "old notes of the skills runs were given could not be deleted");
            }
            match trim_artifacts(&pool, KEEP_DAYS).await {
                Ok(0) => {}
                Ok(artifacts) => {
                    tracing::info!(
                        artifacts,
                        keep_days = KEEP_DAYS,
                        "old assistant artifacts were deleted"
                    );
                }
                Err(error) => {
                    tracing::warn!(%error, "old assistant artifacts could not be deleted")
                }
            }
            match trim_summaries(&pool, KEEP_SUMMARY_DAYS).await {
                Ok(0) => {}
                Ok(runs) => {
                    tracing::info!(
                        runs,
                        keep_days = KEEP_SUMMARY_DAYS,
                        "old assistant run summaries were deleted"
                    );
                }
                Err(error) => {
                    tracing::warn!(%error, "old assistant run summaries could not be deleted");
                }
            }
            match super::memory_cleanup::purge_trashed(&pool, super::memory_cleanup::TRASH_DAYS)
                .await
            {
                Ok(0) => {}
                Ok(memories) => {
                    tracing::info!(memories, "memories left in the Trash too long were deleted");
                }
                Err(error) => {
                    tracing::warn!(%error, "old memories in the Trash could not be deleted")
                }
            }
            match super::threads::purge_deleted(&pool, super::threads::DELETED_KEEP_DAYS).await {
                Ok(0) => {}
                Ok(threads) => {
                    tracing::info!(threads, "deleted conversations were removed for good")
                }
                Err(error) => tracing::warn!(%error, "deleted conversations could not be removed"),
            }
            if let Err(error) = super::memory::trim_recalls(&pool, RECALL_KEEP_DAYS).await {
                tracing::warn!(%error, "old memory recall rows could not be deleted");
            }
            tokio::time::sleep(TRIM_EVERY).await;
        }
    });
}
