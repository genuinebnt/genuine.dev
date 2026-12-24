//! The run index (docs/AGENT-PLAN.md §62 A2, B3): one row per run in `agent_runs` saying who it is for and how it stands.
//! A restart reads it to carry on the owner's unfinished runs; guests' runs are not carried on, because nobody would be
//! watching them.

use agent_core::{Effect, Frame, RunState};
use agent_runtime::hub::Watch;
use serde_json::json;
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use super::chat_mode::ChatMode;
use super::dials::Standing;
use crate::error::AppError;
use crate::infra::agent::failure_causes::FailureCause;
use crate::infra::events;

/// Events the index appends to `domain_events` (plan §62 C4). The payload always carries `audience` so a consumer that
/// only concerns the owner can skip guests' runs without reading the run.
pub const RUN_STARTED: &str = "agent.run_started";
/// A run asked for the owner's yes before a change. Payload: `audience`, `tool`.
pub const RUN_NEEDS_OWNER: &str = "agent.run_needs_owner";
/// A run ended in any way but a failure. Payload: `audience`, `ending` (`finished`, `stopped` or `interrupted`).
pub const RUN_FINISHED: &str = "agent.run_finished";
/// A run could not be driven to an end. Payload: `audience`, `ending` (`failed`).
pub const RUN_FAILED: &str = "agent.run_failed";

/// The event kind that records a run's `ending`.
fn ending_event(ending: &str) -> &'static str {
    if ending == "failed" {
        RUN_FAILED
    } else {
        RUN_FINISHED
    }
}

/// Who a run is for, as the index records it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Audience {
    Admin,
    Guest,
    /// A run a tool of another run started (plan §62 C1). Nobody watches it and nobody resumes it: its parent asked, and
    /// its parent gets the answer.
    Child,
}

impl Audience {
    fn as_str(self) -> &'static str {
        match self {
            Self::Admin => "admin",
            Self::Guest => "guest",
            Self::Child => "child",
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
    insert(pool, run, audience, owner, agent, None, None, None).await
}

/// A reader's run that is written down but not going yet. Dropped before it [`started`](Self::started), because the hub was
/// full or the reader left the line, it is taken off the index again: it asked nothing and must not count against the day.
pub struct InLine {
    pool: PgPool,
    run: Option<Uuid>,
}

impl InLine {
    /// Writes the run down, so its log has something to belong to from its first step.
    pub async fn join(pool: &PgPool, run: Uuid) -> Result<Self, AppError> {
        register(pool, run, Audience::Guest, None, None).await?;
        Ok(Self {
            pool: pool.clone(),
            run: Some(run),
        })
    }

    /// The run is going, and ends as any other.
    pub fn started(mut self) {
        self.run = None;
    }
}

impl Drop for InLine {
    fn drop(&mut self) {
        let Some(run) = self.run.take() else { return };
        let pool = self.pool.clone();
        // Dropped with the process there is no runtime left; the next start ends what never began.
        if let Ok(runtime) = tokio::runtime::Handle::try_current() {
            runtime.spawn(async move {
                let left = sqlx::query(
                    "delete from agent_runs r where r.id = $1 and r.state = 'running' \
                     and not exists (select from agent_run_steps s where s.run_id = r.id)",
                )
                .bind(run)
                .execute(&pool)
                .await;
                if let Err(error) = left {
                    tracing::warn!(%error, %run, "a run that never started could not be taken off the index");
                }
            });
        }
    }
}

/// Records a turn of the owner's chat before it starts, with the mode it runs in and what the owner lets it do without
/// asking, so a restart carries it on under the same rules.
pub async fn register_chat(
    pool: &PgPool,
    run: Uuid,
    owner: Uuid,
    agent: Option<&str>,
    mode: ChatMode,
    standing: &Standing,
) -> Result<(), AppError> {
    insert(
        pool,
        run,
        Audience::Admin,
        Some(owner),
        agent,
        None,
        Some(mode),
        Some(standing),
    )
    .await
}

/// Records a helper run that is about to start: for a tool of `parent`, or for other work of the owner's when there is none.
pub async fn register_child(
    pool: &PgPool,
    run: Uuid,
    parent: Option<Uuid>,
) -> Result<(), AppError> {
    insert(pool, run, Audience::Child, None, None, parent, None, None).await
}

#[expect(
    clippy::too_many_arguments,
    reason = "one argument per column of the row"
)]
async fn insert(
    pool: &PgPool,
    run: Uuid,
    audience: Audience,
    owner: Option<Uuid>,
    agent: Option<&str>,
    parent: Option<Uuid>,
    mode: Option<ChatMode>,
    standing: Option<&Standing>,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    // The run log may have written the row first; either way the row ends up with the run's audience, owner and agent. A
    // message refused for want of a place is started again under the same id, so the row begins anew.
    sqlx::query(
        "insert into agent_runs (id, audience, owner_id, agent, parent_run_id, mode, standing)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (id) do update set audience = excluded.audience, owner_id = excluded.owner_id,
                                        agent = excluded.agent, parent_run_id = excluded.parent_run_id,
                                        mode = excluded.mode, standing = excluded.standing,
                                        state = 'running', ended_at = null, cause = null",
    )
    .bind(run)
    .bind(audience.as_str())
    .bind(owner)
    .bind(agent)
    .bind(parent)
    .bind(mode.map(ChatMode::as_str))
    .bind(standing.map(|standing| json!(standing)))
    .execute(&mut *tx)
    .await?;
    events::append(
        &mut *tx,
        RUN_STARTED,
        Some(run),
        json!({ "audience": audience.as_str(), "agent": agent }),
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

/// Records how a run ended, and why when it ended badly (`cause`, see [`FailureCause`]). A run that already ended keeps its
/// first ending.
pub async fn finish(
    pool: &PgPool,
    run: Uuid,
    ending: &str,
    cause: Option<&str>,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    let audience: Option<Option<String>> = sqlx::query_scalar(
        "update agent_runs set state = $2, ended_at = now(), cause = $3 where id = $1 and state = 'running'
         returning audience",
    )
    .bind(run)
    .bind(ending)
    .bind(cause)
    .fetch_optional(&mut *tx)
    .await?;
    // Only the call that ended the run tells the world, so a second `finish` leaves one event, not two.
    if let Some(audience) = audience {
        events::append(
            &mut *tx,
            ending_event(ending),
            Some(run),
            json!({ "audience": audience, "ending": ending }),
        )
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

/// Follows a run to its end, tells the events outbox each time it asks the owner, and records the ending. Returns quietly
/// if the process stops first: the run stays `running` in the index, which is what lets the next start carry it on.
pub async fn follow(pool: PgPool, audience: Audience, mut watch: Watch, run: Uuid) {
    while let Some(frame) = watch.next().await {
        let (ending, cause) = match &frame {
            Frame::Finished { run } => (
                ending_of(&run.state),
                FailureCause::of(&run.state).map(FailureCause::key),
            ),
            Frame::Failed { .. } => ("failed", None),
            Frame::Effect {
                effect: Effect::RequestOwner { call },
            } => {
                let payload = json!({ "audience": audience.as_str(), "tool": call.tool.as_str() });
                if let Err(error) = events::append(&pool, RUN_NEEDS_OWNER, Some(run), payload).await
                {
                    tracing::error!(%error, "a run's request for the owner could not be announced");
                }
                continue;
            }
            _ => continue,
        };
        if let Err(error) = finish(&pool, run, ending, cause.as_deref()).await {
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
    /// The chat mode it was started in, as [`ChatMode::as_str`] names it.
    pub mode: Option<String>,
    /// What it could do without asking, as [`Standing`] keeps it.
    pub standing: Option<serde_json::Value>,
    /// Whether a routine started it, so it goes on as background work and not as the owner's own question.
    pub background: bool,
}

/// What a restart finds: the owner's runs to carry on. Guests' unfinished runs, runs tried too often and runs whose log
/// is empty (lost before their first step) are marked `interrupted` first, so they are never picked up again.
pub async fn unfinished(pool: &PgPool) -> Result<Vec<Unfinished>, AppError> {
    sqlx::query(
        "with ended as (
             update agent_runs r set state = 'interrupted', ended_at = now()
             where r.state = 'running' and r.audience is not null
               and (r.audience <> 'admin' or r.owner_id is null or r.resumes >= $1
                    or not exists (select 1 from agent_run_steps s where s.run_id = r.id))
             returning r.id, r.audience
         )
         insert into domain_events (kind, aggregate_id, payload)
         select $2, id, jsonb_build_object('audience', audience, 'ending', 'interrupted') from ended",
    )
    .bind(MAX_RESUMES)
    .bind(RUN_FINISHED)
    .execute(pool)
    .await?;
    Ok(sqlx::query_as::<_, Unfinished>(
        "select r.id, r.owner_id, r.resumes, r.agent, r.mode, r.standing,
                exists (select 1 from agent_workflow_slots w where r.id = any(w.run_ids)) as background
         from agent_runs r
         where r.state = 'running' and r.audience = 'admin' and r.owner_id is not null
         order by r.created_at",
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

/// Forgets how often a run was carried on, once it has gone on long enough to show that it does not take the server down.
/// Without this a run that only waits for the owner would be given up after a few restarts.
pub async fn carried_on_well(pool: &PgPool, run: Uuid) -> Result<(), AppError> {
    sqlx::query("update agent_runs set resumes = 0 where id = $1 and state = 'running'")
        .bind(run)
        .execute(pool)
        .await?;
    Ok(())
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
