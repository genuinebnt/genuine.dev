//! The run index (docs/AGENT-PLAN.md §62 A2, B3): one row per run in `agent_runs` saying who it is for and how it stands.
//! A restart reads it to carry on the owner's unfinished runs; guests' runs are not carried on, because nobody would be
//! watching them.

use agent_core::{Frame, RunState};
use agent_runtime::hub::Watch;
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use crate::error::AppError;

/// Who a run is for, as the index records it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Audience {
    Admin,
    Guest,
}

impl Audience {
    fn as_str(self) -> &'static str {
        match self {
            Self::Admin => "admin",
            Self::Guest => "guest",
        }
    }
}

/// How a run ended, as the index records it.
pub fn ending_of(state: &RunState) -> &'static str {
    match state {
        RunState::Done => "finished",
        RunState::Cancelled => "stopped",
        RunState::Failed(_) => "failed",
        // A run the driver let go of without ending (its inbox closed while it waited): nobody can answer it any more.
        _ => "interrupted",
    }
}

/// A restart will try a run this many times; a run that keeps taking the server down is not tried again.
pub const MAX_RESUMES: i32 = 2;

/// Records a run before it starts.
pub async fn register(
    pool: &PgPool,
    run: Uuid,
    audience: Audience,
    owner: Option<Uuid>,
    agent: Option<&str>,
) -> Result<(), AppError> {
    // The run log may have written the row first; either way the row ends up with the run's audience, owner and agent.
    sqlx::query(
        "insert into agent_runs (id, audience, owner_id, agent) values ($1, $2, $3, $4)
         on conflict (id) do update set audience = excluded.audience, owner_id = excluded.owner_id,
                                        agent = excluded.agent",
    )
    .bind(run)
    .bind(audience.as_str())
    .bind(owner)
    .bind(agent)
    .execute(pool)
    .await?;
    Ok(())
}

/// Records how a run ended. A run that already ended keeps its first ending.
pub async fn finish(pool: &PgPool, run: Uuid, ending: &str) -> Result<(), AppError> {
    sqlx::query(
        "update agent_runs set state = $2, ended_at = now() where id = $1 and state = 'running'",
    )
    .bind(run)
    .bind(ending)
    .execute(pool)
    .await?;
    Ok(())
}

/// Follows a run to its end and records the ending. Returns quietly if the process stops first: the run stays `running`
/// in the index, which is what lets the next start carry it on.
pub async fn follow(pool: PgPool, mut watch: Watch, run: Uuid) {
    while let Some(frame) = watch.next().await {
        let ending = match &frame {
            Frame::Finished { run } => ending_of(&run.state),
            Frame::Failed { .. } => "failed",
            _ => continue,
        };
        if let Err(error) = finish(&pool, run, ending).await {
            tracing::error!(%error, "a run's ending could not be recorded");
        }
        return;
    }
}

/// An owner's run a restart should carry on.
#[derive(Debug, FromRow)]
pub struct Unfinished {
    pub id: Uuid,
    pub owner_id: Uuid,
    pub resumes: i32,
    /// The agent it was started as; `None` for the owner's default.
    pub agent: Option<String>,
}

/// What a restart finds: the owner's runs to carry on. Guests' unfinished runs, runs tried too often and runs whose log
/// is empty (lost before their first step) are marked `interrupted` first, so they are never picked up again.
pub async fn unfinished(pool: &PgPool) -> Result<Vec<Unfinished>, AppError> {
    sqlx::query(
        "update agent_runs r set state = 'interrupted', ended_at = now()
         where r.state = 'running' and r.audience is not null
           and (r.audience <> 'admin' or r.owner_id is null or r.resumes >= $1
                or not exists (select 1 from agent_run_steps s where s.run_id = r.id))",
    )
    .bind(MAX_RESUMES)
    .execute(pool)
    .await?;
    Ok(sqlx::query_as::<_, Unfinished>(
        "select id, owner_id, resumes, agent from agent_runs
         where state = 'running' and audience = 'admin' and owner_id is not null
         order by created_at",
    )
    .fetch_all(pool)
    .await?)
}

/// Claims a run for this process. The claim only succeeds if no other process claimed it since `seen` was read, so two
/// servers starting at once cannot both carry it on.
pub async fn claim(pool: &PgPool, run: &Unfinished) -> Result<bool, AppError> {
    let claimed = sqlx::query(
        "update agent_runs set resumes = resumes + 1 where id = $1 and state = 'running' and resumes = $2",
    )
    .bind(run.id)
    .bind(run.resumes)
    .execute(pool)
    .await?;
    Ok(claimed.rows_affected() == 1)
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::{ErrorClass, Failure};

    #[test]
    fn a_run_that_was_let_go_without_an_ending_is_recorded_as_interrupted_not_finished() {
        assert_eq!(ending_of(&RunState::Done), "finished");
        assert_eq!(ending_of(&RunState::Cancelled), "stopped");
        assert_eq!(ending_of(&RunState::AwaitingOwner), "interrupted");
        let failed = RunState::Failed(Failure::Model {
            class: ErrorClass::Timeout,
        });
        assert_eq!(ending_of(&failed), "failed");
    }
}
