//! Answers the owner pinned to the admin home (docs/AGENT-PLAN.md §67): the question, and the newest answer it got. Asking it
//! again makes another version of the turn, as Regenerate does, so the card and the conversation show the same thing.

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

/// How much of an answer a card is given: more than it shows, less than a long article.
const SHOWN_CHARS: i32 = 1_200;

/// A pinned question as its card shows it.
#[derive(Debug, Serialize, FromRow)]
pub struct PinnedAnswer {
    /// The turn that was pinned, which names the card.
    pub run_id: Uuid,
    pub thread_id: Uuid,
    pub prompt: String,
    /// The start of the newest finished answer.
    pub answer: String,
    #[serde(with = "time::serde::rfc3339")]
    pub answered_at: OffsetDateTime,
    /// It was asked again and the answer is not here yet.
    pub asking: bool,
    /// Its conversation is paused, so a question asked again waits until the owner goes on with it.
    pub paused: bool,
    /// Why there is no newer answer, when it was asked again and got none.
    pub problem: Option<String>,
}

/// What pinning an answer came to.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Pinned {
    /// The turn that names the card.
    pub run: Uuid,
    /// Whether the card is new: the same question may have been pinned before, by another of its versions.
    pub added: bool,
}

/// Every pinned question, the first pinned first. One whose conversation is deleted is left out, and is back with it.
pub async fn list(pool: &PgPool) -> Result<Vec<PinnedAnswer>, AppError> {
    Ok(sqlx::query_as(
        "select p.run_id, t.thread_id, t.prompt, left(shown.answer, $1) as answer, shown.created_at as answered_at,
                newest.status = 'running' or (line.run_id is not null and line.problem is null) as asking,
                h.paused_at is not null as paused,
                case when line.problem is not null then line.problem
                     when newest.status = 'failed' then 'The last try ended without an answer.' end as problem
         from agent_pinned_answers p
         join agent_thread_turns t on t.run_id = p.run_id
         join agent_threads h on h.id = t.thread_id and h.deleted_at is null
         join lateral (
             select v.answer, v.created_at from agent_thread_turns v
             where v.thread_id = t.thread_id and v.after_run is not distinct from t.after_run and v.prompt = t.prompt
               and v.status = 'finished' and v.answer is not null
             order by v.created_at desc, v.run_id desc limit 1
         ) shown on true
         join lateral (
             select v.status from agent_thread_turns v
             where v.thread_id = t.thread_id and v.after_run is not distinct from t.after_run and v.prompt = t.prompt
             order by v.created_at desc, v.run_id desc limit 1
         ) newest on true
         left join lateral (
             select w.run_id, w.problem from agent_waiting_messages w
             where w.thread_id = t.thread_id and w.request ->> 'instead_of' = p.run_id::text and w.request ->> 'prompt' = t.prompt
             order by w.created_at desc, w.run_id desc limit 1
         ) line on true
         order by p.pinned_at, p.run_id",
    )
    .bind(SHOWN_CHARS)
    .fetch_all(pool)
    .await?)
}

/// Pins the answer of `run`; a question pinned already stays one card. `None` when `run` is not a finished answer.
pub async fn pin(pool: &PgPool, run: Uuid) -> Result<Option<Pinned>, AppError> {
    let already: Option<Uuid> = sqlx::query_scalar(
        "select p.run_id from agent_pinned_answers p
         join agent_thread_turns pinned on pinned.run_id = p.run_id
         join agent_thread_turns t on t.run_id = $1
         where pinned.thread_id = t.thread_id and pinned.after_run is not distinct from t.after_run and pinned.prompt = t.prompt",
    )
    .bind(run)
    .fetch_optional(pool)
    .await?;
    if let Some(run) = already {
        return Ok(Some(Pinned { run, added: false }));
    }
    let run: Option<Uuid> = sqlx::query_scalar(
        "insert into agent_pinned_answers (run_id)
         select t.run_id from agent_thread_turns t join agent_threads h on h.id = t.thread_id and h.deleted_at is null
         where t.run_id = $1 and t.status = 'finished' and t.answer is not null
         on conflict (run_id) do update set run_id = excluded.run_id
         returning run_id",
    )
    .bind(run)
    .fetch_optional(pool)
    .await?;
    Ok(run.map(|run| Pinned { run, added: true }))
}

/// Takes the card off the home. The conversation keeps its answers.
pub async fn unpin(pool: &PgPool, run: Uuid) -> Result<bool, AppError> {
    let removed = sqlx::query("delete from agent_pinned_answers where run_id = $1")
        .bind(run)
        .execute(pool)
        .await?;
    Ok(removed.rows_affected() > 0)
}

/// Takes back the tries at asking `run` again that could not be started, so they do not hold up the next one.
pub async fn forget_failed_tries(pool: &PgPool, run: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "delete from agent_waiting_messages where problem is not null and request ->> 'instead_of' = $1::text",
    )
    .bind(run)
    .execute(pool)
    .await?;
    Ok(())
}
