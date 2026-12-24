//! Clearing a conversation, part by part (docs/AGENT-PLAN.md §54; board Agent.dc.html "Clear a session"). What the owner
//! ticks stops being used at once and waits 30 days: until then `undo` puts all of it back, after that the daily job deletes
//! it for good. What a run cost is kept in the usage log whatever is ticked, so the month's total stays right.

use agent_core::RunId;
use agent_ports::stores::{
    Clearing, ConversationId, Memory, MemoryFilter, MemoryId, MemoryState, Turn,
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use super::stores::Stores;
use super::threads::{DELETED_KEEP_DAYS, days_ago};
use super::waiting;
use crate::error::AppError;

/// What a conversation holds, for the words beside each tick.
#[derive(Debug, PartialEq, Eq, Serialize)]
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

/// The runs of the turns asked in `thread`, not of those it shares with the one it was copied from.
fn its_own(turns: &[Turn], thread: ConversationId) -> Vec<RunId> {
    let own = turns.iter().filter(|turn| turn.conversation == thread);
    own.map(|turn| turn.asked.run).collect()
}

/// The notes learned in `runs` that are not in the Trash.
async fn learned_in(stores: &Stores, runs: Vec<RunId>) -> Result<Vec<Memory>, AppError> {
    let filter = MemoryFilter {
        learned_in: Some(runs),
        trashed: Some(false),
        ..MemoryFilter::default()
    };
    Ok(stores.memories.list(&filter).await?)
}

/// What `thread` holds; `None` when there is no such conversation, or it is deleted already.
pub async fn holds(stores: &Stores, thread: Uuid) -> Result<Option<Holds>, AppError> {
    let id = ConversationId(thread);
    let Some(conversation) = stores.conversations.get(id).await? else {
        return Ok(None);
    };
    if conversation.deleted {
        return Ok(None);
    }
    let turns = stores.conversations.turns(id).await?;
    let runs = its_own(&turns, id);
    let answers = turns.iter().filter(|turn| {
        turn.conversation == id && turn.answer.as_ref().is_some_and(|said| !said.is_empty())
    });
    let notes = learned_in(stores, runs.clone()).await?;
    let noted = |state| notes.iter().filter(|note| note.state == state).count();
    let count = |number: usize| i64::try_from(number).unwrap_or(i64::MAX);
    Ok(Some(Holds {
        messages: count(runs.len() + answers.count()),
        runs: count(runs.len()),
        working: conversation.summary.is_some(),
        memories: count(noted(MemoryState::Approved)),
        proposed: count(noted(MemoryState::Proposed)),
    }))
}

/// Clears `parts` of `thread`; false when there is no such conversation.
pub async fn clear(
    pool: &PgPool,
    stores: &Stores,
    thread: Uuid,
    parts: Parts,
) -> Result<bool, AppError> {
    let id = ConversationId(thread);
    let notes: Vec<Uuid> = if parts.memories {
        let turns = stores.conversations.turns(id).await?;
        let notes = learned_in(stores, its_own(&turns, id)).await?;
        notes.iter().map(|note| note.id.0).collect()
    } else {
        Vec::new()
    };
    let clearing = Clearing {
        summary: parts.working,
        logs: parts.traces,
        conversation: parts.messages,
        elsewhere: notes.clone(),
    };
    // The clearing names the notes before they move, so no note is ever in the Trash that Undo does not know of.
    if !stores.conversations.clear(id, clearing).await? {
        return Ok(false);
    }
    let named = MemoryFilter {
        only: Some(notes.into_iter().map(MemoryId).collect()),
        ..MemoryFilter::default()
    };
    stores.memories.trash(&named).await?;
    if parts.messages {
        waiting::hold_for_deleted(pool, thread).await?;
    }
    Ok(true)
}

/// Puts back everything clearings of `thread` set aside: its working memory (unless it has written a new one since) and the
/// notes they moved to the Trash. Part of bringing a deleted conversation back.
pub async fn undo(stores: &Stores, thread: Uuid) -> Result<(), AppError> {
    let id = ConversationId(thread);
    let notes = stores.conversations.set_aside_elsewhere(id).await?;
    let notes: Vec<MemoryId> = notes.into_iter().map(MemoryId).collect();
    stores.memories.restore(&notes).await?;
    Ok(stores.conversations.undo_clearings(id).await?)
}

/// Deletes for good what was cleared more than 30 days ago: the traces and index rows of the runs named, those of the runs
/// they started, and the set-aside copy itself. A run a test case was made from keeps its row, with its whole family. Has to
/// run before deleted conversations are purged, which would take these rows with them. Returns how many clearings were
/// carried out.
pub async fn purge(pool: &PgPool, stores: &Stores) -> Result<u64, AppError> {
    let due = stores
        .conversations
        .due_clearings(days_ago(DELETED_KEEP_DAYS))
        .await?;
    let runs = due.iter().flat_map(|clearing| &clearing.runs);
    let runs: Vec<Uuid> = runs.map(|run| run.0).collect();
    let mut tx = pool.begin().await?;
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
    tx.commit().await?;
    // Forgotten only once the logs are gone: a stop in between has the next run delete them again, which changes nothing.
    let ids: Vec<Uuid> = due.iter().map(|clearing| clearing.id).collect();
    stores.conversations.forget_clearings(&ids).await?;
    Ok(ids.len() as u64)
}
