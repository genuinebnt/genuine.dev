//! How long the assistant's run logs are kept (docs/AGENT-PLAN.md §49, §62 A8). A finished run keeps its row in
//! `agent_runs` (who, when, how it ended); its step log, which holds what was asked and answered, is deleted once it is
//! older than the keep time. This matters most for guests, whose questions are otherwise stored with no end date.

use std::time::Duration;

use sqlx::PgPool;

/// Days a finished run's step log is kept. The plan makes this a setting on the Data and privacy page; until that
/// screen is drawn it is fixed here.
pub const KEEP_DAYS: i32 = 30;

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

/// Starts the daily job that trims old step logs.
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
            tokio::time::sleep(TRIM_EVERY).await;
        }
    });
}
