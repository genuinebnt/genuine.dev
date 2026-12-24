//! Clearing a conversation, part by part (docs/AGENT-PLAN.md §54; board Agent.dc.html "Clear a session"). What the owner
//! ticks stops being used at once and waits 30 days: until then `undo` puts all of it back, after that the daily job deletes
//! it for good. What a run cost is kept in the usage log whatever is ticked, so the month's total stays right.

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use super::threads::DELETED_KEEP_DAYS;
use super::waiting;
use crate::error::AppError;

/// What a conversation holds, for the words beside each tick.
#[derive(Debug, PartialEq, Eq, Serialize, FromRow)]
pub struct Holds {
    /// Questions and answers.
    pub messages: i64,
    pub runs: i64,
    /// Whether it keeps a running summary of its older turns.
    pub working: bool,
    /// Notes in force that were learned in it.
    pub memories: i64,
    /// Notes proposed in it that are still waiting.
    pub proposed: i64,
}

/// The parts the owner ticked.
#[derive(Debug, Clone, Copy, Default, Deserialize)]
pub struct Parts {
    #[serde(default)]
    pub messages: bool,
    #[serde(default)]
    pub working: bool,
    #[serde(default)]
    pub traces: bool,
    #[serde(default)]
    pub memories: bool,
}

impl Parts {
    /// Whether nothing was ticked.
    pub fn is_empty(self) -> bool {
        !(self.messages || self.working || self.traces || self.memories)
    }
}

/// What `thread` holds; `None` when there is no such conversation, or it is deleted already.
pub async fn holds(pool: &PgPool, thread: Uuid) -> Result<Option<Holds>, AppError> {
    Ok(sqlx::query_as(
        "select (select count(*) * 2 - count(*) filter (where coalesce(answer, '') = '')
                 from agent_thread_turns u where u.thread_id = t.id) as messages,
                (select count(*) from agent_thread_turns u where u.thread_id = t.id) as runs,
                t.summary is not null as working,
                (select count(*) from agent_memories m join agent_thread_turns u on u.run_id = m.source_run
                 where u.thread_id = t.id and m.trashed_at is null and m.state = 'approved') as memories,
                (select count(*) from agent_memories m join agent_thread_turns u on u.run_id = m.source_run
                 where u.thread_id = t.id and m.trashed_at is null and m.state = 'proposed') as proposed
         from agent_threads t where t.id = $1 and t.deleted_at is null",
    )
    .bind(thread)
    .fetch_optional(pool)
    .await?)
}

/// Clears `parts` of `thread`; false when there is no such conversation.
pub async fn clear(pool: &PgPool, thread: Uuid, parts: Parts) -> Result<bool, AppError> {
    let mut tx = pool.begin().await?;
    let there: Option<Uuid> = sqlx::query_scalar(
        "select id from agent_threads where id = $1 and deleted_at is null for update",
    )
    .bind(thread)
    .fetch_optional(&mut *tx)
    .await?;
    if there.is_none() {
        return Ok(false);
    }
    let memories: Vec<Uuid> = if parts.memories {
        sqlx::query_scalar(
            "update agent_memories m
             set trashed_at = now(), embedding = null, embedding_model = null, updated_at = now()
             from agent_thread_turns u
             where u.thread_id = $1 and m.source_run = u.run_id and m.trashed_at is null
             returning m.id",
        )
        .bind(thread)
        .fetch_all(&mut *tx)
        .await?
    } else {
        Vec::new()
    };
    sqlx::query(
        "insert into agent_thread_clears (id, thread_id, summary, summary_through, runs, memories)
         select $1, t.id, case when $3 then t.summary end, case when $3 then t.summary_through end,
                case when $4 then array(select run_id from agent_thread_turns where thread_id = t.id)
                     else '{}'::uuid[] end,
                $5
         from agent_threads t where t.id = $2",
    )
    .bind(Uuid::now_v7())
    .bind(thread)
    .bind(parts.working)
    .bind(parts.traces)
    .bind(memories)
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "update agent_threads
         set summary = case when $2 then null else summary end,
             summary_through = case when $2 then null else summary_through end,
             deleted_at = case when $3 then now() end
         where id = $1",
    )
    .bind(thread)
    .bind(parts.working)
    .bind(parts.messages)
    .execute(&mut *tx)
    .await?;
    if parts.messages {
        waiting::hold_for_deleted(&mut tx, thread).await?;
    }
    tx.commit().await?;
    Ok(true)
}

/// Puts back everything clearings of `thread` set aside: its working memory (unless it has written a new one since) and the
/// notes they moved to the Trash. Part of bringing a deleted conversation back.
pub async fn undo(tx: &mut sqlx::PgConnection, thread: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "update agent_threads t set summary = c.summary, summary_through = c.summary_through
         from agent_thread_clears c
         where t.id = $1 and c.thread_id = t.id and c.summary is not null and t.summary is null",
    )
    .bind(thread)
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "update agent_memories set trashed_at = null, updated_at = now()
         where id in (select unnest(memories) from agent_thread_clears where thread_id = $1)",
    )
    .bind(thread)
    .execute(&mut *tx)
    .await?;
    sqlx::query("delete from agent_thread_clears where thread_id = $1")
        .bind(thread)
        .execute(&mut *tx)
        .await?;
    Ok(())
}

/// Deletes for good what was cleared more than 30 days ago: the traces and index rows of the runs named, those of the runs
/// they started, and the set-aside copy itself. A run a test case was made from keeps its row, with its whole family. Has to
/// run before deleted conversations are purged, which would take these rows with them. Returns how many clearings were
/// carried out.
pub async fn purge(pool: &PgPool) -> Result<u64, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let due: Vec<(Uuid, Vec<Uuid>)> = sqlx::query_as(
        "select id, runs from agent_thread_clears where cleared_at < now() - make_interval(days => $1) for update",
    )
    .bind(DELETED_KEEP_DAYS)
    .fetch_all(&mut *tx)
    .await?;
    let runs: Vec<Uuid> = due.iter().flat_map(|(_, runs)| runs.clone()).collect();
    let family: Vec<(Uuid, bool)> = sqlx::query_as(
        "with recursive family (id, root) as (
             select id, id from agent_runs where id = any($1)
             union select child.id, family.root from agent_runs child join family on child.parent_run_id = family.id)
         select id, exists (select 1 from agent_eval_cases c join family kin on kin.id = c.source_run
                            where kin.root = family.root)
         from family",
    )
    .bind(&runs)
    .fetch_all(&mut *tx)
    .await?;
    let runs: Vec<Uuid> = family.iter().map(|(id, _)| *id).collect();
    let removable: Vec<Uuid> = family
        .iter()
        .filter(|(_, has_case)| !has_case)
        .map(|(id, _)| *id)
        .collect();
    for table in ["steps", "frames", "skills"] {
        let sql = format!("delete from agent_run_{table} where run_id = any($1)");
        sqlx::query(sqlx::AssertSqlSafe(sql))
            .bind(&runs)
            .execute(&mut *tx)
            .await?;
    }
    sqlx::query("delete from agent_artifacts where run_id = any($1)")
        .bind(&runs)
        .execute(&mut *tx)
        .await?;
    sqlx::query("delete from agent_runs where id = any($1)")
        .bind(&removable)
        .execute(&mut *tx)
        .await?;
    let ids: Vec<Uuid> = due.iter().map(|(id, _)| *id).collect();
    let done = sqlx::query("delete from agent_thread_clears where id = any($1)")
        .bind(&ids)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(done.rows_affected())
}
