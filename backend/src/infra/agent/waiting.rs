//! Messages that wait to be started (docs/AGENT-PLAN.md §41, §54): sent while every place was taken, while the conversation was
//! still being answered, or while it was paused. They are rows, so they start whether or not anyone is still looking.

use std::collections::HashSet;

use serde::Serialize;
use serde_json::Value;
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use super::files::{self, FileRow};
use super::reply::Reply;
use super::stores::Stores;
use super::threads;
use crate::error::AppError;

/// The most messages that may wait at once.
pub const MOST_WAITING: i64 = 8;

/// How long the server may take to start a message it claimed. An older claim was left by one that went down in between.
const CLAIM_MINUTES: i32 = 2;

/// A message as the page shows it while it waits.
#[derive(Debug, Serialize)]
pub struct WaitingMessage {
    /// The run it starts when its turn comes.
    pub run: Uuid,
    pub text: String,
    pub files: Vec<FileRow>,
    /// The turn it goes after, or in the place of, when that is not the end of the conversation.
    pub after: Option<Uuid>,
    pub instead_of: Option<Uuid>,
    /// The earlier answer it replies to, as it was sent.
    pub reply_to: Option<Reply>,
    /// Why it could not be started.
    pub problem: Option<String>,
}

/// A message in line, and what holds it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, FromRow)]
pub struct InLine {
    pub run_id: Uuid,
    /// Its conversation was paused by the owner.
    pub paused: bool,
    /// Something of its own conversation comes first: an answer still being written, or an earlier message.
    pub behind: bool,
}

impl InLine {
    /// Whether it only waits for a free place among the owner's runs.
    pub fn ready(self) -> bool {
        !self.paused && !self.behind
    }
}

/// What taking a message back found.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TakenBack {
    Yes,
    /// It is being started, or has been.
    Started,
}

/// Adds a message to the end of the line. False, adding nothing, when [`MOST_WAITING`] wait already.
pub async fn add(
    pool: &PgPool,
    run: Uuid,
    owner: Uuid,
    thread: Uuid,
    request: &Value,
) -> Result<bool, AppError> {
    let added = sqlx::query(
        "insert into agent_waiting_messages (run_id, owner_id, thread_id, request)
         select $1, $2, $3, $4 where (select count(*) from agent_waiting_messages where problem is null) < $5",
    )
    .bind(run)
    .bind(owner)
    .bind(thread)
    .bind(request)
    .bind(MOST_WAITING)
    .execute(pool)
    .await?;
    Ok(added.rows_affected() > 0)
}

/// What waits in a conversation, in the order it goes.
pub async fn of_thread(pool: &PgPool, thread: Uuid) -> Result<Vec<WaitingMessage>, AppError> {
    let rows: Vec<(Uuid, Value, Option<String>)> = sqlx::query_as(
        "select run_id, request, problem from agent_waiting_messages where thread_id = $1 order by created_at, run_id",
    )
    .bind(thread)
    .fetch_all(pool)
    .await?;
    let mut messages = Vec::with_capacity(rows.len());
    for (run, request, problem) in rows {
        let place = |name: &str| request[name].as_str().and_then(|id| id.parse().ok());
        messages.push(WaitingMessage {
            run,
            text: request["prompt"].as_str().unwrap_or_default().to_owned(),
            files: files::still_kept(pool, &ids_of(&request["files"])).await?,
            after: place("after"),
            instead_of: place("instead_of"),
            reply_to: serde_json::from_value(request["reply_to"].clone()).unwrap_or_default(),
            problem,
        });
    }
    Ok(messages)
}

fn ids_of(list: &Value) -> Vec<Uuid> {
    let named = list.as_array().into_iter().flatten();
    named.filter_map(|id| id.as_str()?.parse().ok()).collect()
}

/// The conversation a message in line belongs to.
pub async fn thread_of(pool: &PgPool, run: Uuid) -> Result<Option<Uuid>, AppError> {
    Ok(
        sqlx::query_scalar("select thread_id from agent_waiting_messages where run_id = $1")
            .bind(run)
            .fetch_optional(pool)
            .await?,
    )
}

/// Every message in line, first come first. One that could not be started is not among them, but holds back those behind it in
/// its conversation: they were written to follow it.
pub async fn line(pool: &PgPool) -> Result<Vec<InLine>, AppError> {
    Ok(sqlx::query_as(
        "select w.run_id, h.paused_at is not null as paused,
                exists (select 1 from agent_waiting_messages e
                        where e.thread_id = w.thread_id and (e.created_at, e.run_id) < (w.created_at, w.run_id))
                or exists (select 1 from agent_thread_turns t
                           where t.thread_id = w.thread_id and t.status = 'running') as behind
         from agent_waiting_messages w join agent_threads h on h.id = w.thread_id
         where w.problem is null and h.deleted_at is null
         order by w.created_at, w.run_id",
    )
    .fetch_all(pool)
    .await?)
}

/// Takes the message for starting it and returns its owner and request; `None` when it was taken back or somebody else has it.
pub async fn claim(pool: &PgPool, run: Uuid) -> Result<Option<(Uuid, Value)>, AppError> {
    Ok(sqlx::query_as(
        "update agent_waiting_messages set claimed_at = now()
         where run_id = $1 and problem is null
           and (claimed_at is null or claimed_at < now() - make_interval(mins => $2))
         returning owner_id, request || jsonb_build_object('thread', thread_id)",
    )
    .bind(run)
    .bind(CLAIM_MINUTES)
    .fetch_optional(pool)
    .await?)
}

/// Puts a claimed message back in its place in the line.
pub async fn release(pool: &PgPool, run: Uuid) -> Result<(), AppError> {
    sqlx::query("update agent_waiting_messages set claimed_at = null where run_id = $1")
        .bind(run)
        .execute(pool)
        .await?;
    Ok(())
}

/// Keeps a message that could not be started, with the reason, until the owner says what to do with it.
pub async fn fail(pool: &PgPool, run: Uuid, problem: &str) -> Result<(), AppError> {
    sqlx::query(
        "update agent_waiting_messages set claimed_at = null, problem = $2 where run_id = $1",
    )
    .bind(run)
    .bind(problem)
    .execute(pool)
    .await?;
    Ok(())
}

/// Takes a message that has started out of the line.
pub async fn started(pool: &PgPool, run: Uuid) -> Result<(), AppError> {
    sqlx::query("delete from agent_waiting_messages where run_id = $1")
        .bind(run)
        .execute(pool)
        .await?;
    Ok(())
}

/// Takes out what a server that went down had started: its turn is in the conversation.
pub async fn forget_started(pool: &PgPool) -> Result<(), AppError> {
    sqlx::query(
        "delete from agent_waiting_messages w
         where w.claimed_at < now() - make_interval(mins => $1)
           and exists (select 1 from agent_thread_turns t where t.run_id = w.run_id)",
    )
    .bind(CLAIM_MINUTES)
    .execute(pool)
    .await?;
    Ok(())
}

/// Why a message in line could not be started, `Some(None)` while it waits, and `None` once it is out of the line.
pub async fn problem_of(pool: &PgPool, run: Uuid) -> Result<Option<Option<String>>, AppError> {
    Ok(
        sqlx::query_scalar("select problem from agent_waiting_messages where run_id = $1")
            .bind(run)
            .fetch_optional(pool)
            .await?,
    )
}

/// Takes a message back before it starts, and the conversation with it when it was opened only for this.
pub async fn take_back(pool: &PgPool, stores: &Stores, run: Uuid) -> Result<TakenBack, AppError> {
    let thread: Option<Uuid> = sqlx::query_scalar(
        "delete from agent_waiting_messages
         where run_id = $1 and (claimed_at is null or claimed_at < now() - make_interval(mins => $2))
           and not exists (select 1 from agent_thread_turns t where t.run_id = $1)
         returning thread_id",
    )
    .bind(run)
    .bind(CLAIM_MINUTES)
    .fetch_optional(pool)
    .await?;
    let Some(thread) = thread else {
        return Ok(TakenBack::Started);
    };
    threads::remove_empty(stores, thread).await?;
    Ok(TakenBack::Yes)
}

/// The conversations with a message in line.
pub async fn threads_in_line(pool: &PgPool) -> Result<HashSet<Uuid>, AppError> {
    let threads: Vec<Uuid> = sqlx::query_scalar(
        "select distinct thread_id from agent_waiting_messages where problem is null",
    )
    .fetch_all(pool)
    .await?;
    Ok(threads.into_iter().collect())
}

/// What waits in a conversation the owner deletes is not sent when they bring it back later: it says why instead.
pub async fn hold_for_deleted(pool: &PgPool, thread: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "update agent_waiting_messages set problem = 'The conversation was deleted before this was sent.'
         where thread_id = $1 and problem is null and claimed_at is null",
    )
    .bind(thread)
    .execute(pool)
    .await?;
    Ok(())
}
