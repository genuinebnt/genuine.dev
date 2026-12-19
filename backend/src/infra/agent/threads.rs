//! The assistant's conversations (docs/AGENT-PLAN.md §41): create, continue, list, search, rename, pin and archive.
//! A thread is a list of turns, one per run. Plain `sqlx` queries over migration 0082's tables.

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

/// A thread as the history list shows it.
#[derive(Debug, Serialize, FromRow)]
pub struct ThreadRow {
    pub id: Uuid,
    pub title: String,
    pub pinned: bool,
    pub archived: bool,
    pub turns: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
}

/// One question and its answer.
#[derive(Debug, Serialize, FromRow)]
pub struct TurnRow {
    pub run_id: Uuid,
    pub prompt: String,
    pub answer: Option<String>,
    pub status: String,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

/// How a turn ended.
#[derive(Debug, Clone, Copy)]
pub enum Ending {
    Finished,
    Failed,
    Stopped,
}

impl Ending {
    fn as_str(self) -> &'static str {
        match self {
            Self::Finished => "finished",
            Self::Failed => "failed",
            Self::Stopped => "stopped",
        }
    }
}

/// What may change about a thread.
#[derive(Debug, Default)]
pub struct Patch {
    pub title: Option<String>,
    pub pinned: Option<bool>,
    pub archived: Option<bool>,
}

const MAX_TITLE_CHARS: usize = 80;
/// The model is shown the latest turns of a thread, not all of them: a long thread would crowd out the question.
const CONTEXT_TURNS: i64 = 12;
const CONTEXT_ANSWER_CHARS: usize = 4_000;
const CONTEXT_TOTAL_CHARS: usize = 24_000;

/// A title from the first question: its first line, shortened at a word.
pub fn title_from(prompt: &str) -> String {
    let line = prompt
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or("New chat");
    if line.chars().count() <= MAX_TITLE_CHARS {
        return line.to_owned();
    }
    let cut: String = line.chars().take(MAX_TITLE_CHARS).collect();
    let at_word = cut
        .rfind(' ')
        .filter(|&i| i > MAX_TITLE_CHARS / 2)
        .unwrap_or(cut.len());
    format!("{}…", cut[..at_word].trim_end())
}

pub async fn create(pool: &PgPool, title: &str) -> Result<Uuid, AppError> {
    let id = Uuid::now_v7();
    sqlx::query("insert into agent_threads (id, title) values ($1, $2)")
        .bind(id)
        .bind(title)
        .execute(pool)
        .await?;
    Ok(id)
}

pub async fn exists(pool: &PgPool, thread: Uuid) -> Result<bool, AppError> {
    Ok(
        sqlx::query_scalar("select exists (select 1 from agent_threads where id = $1)")
            .bind(thread)
            .fetch_one(pool)
            .await?,
    )
}

/// What the model is shown of earlier turns: the latest finished ones, oldest first, as (question, answer) pairs, within a
/// total size. Turns that were stopped or failed are not shown: half an answer would read as the assistant's own words.
pub async fn context(pool: &PgPool, thread: Uuid) -> Result<Vec<(String, String)>, AppError> {
    let rows: Vec<(String, String)> = sqlx::query_as(
        "select prompt, answer from agent_thread_turns
         where thread_id = $1 and status = 'finished' and answer is not null and answer <> ''
         order by created_at desc limit $2",
    )
    .bind(thread)
    .bind(CONTEXT_TURNS)
    .fetch_all(pool)
    .await?;
    Ok(fit(rows.into_iter().rev().collect()))
}

/// Cuts each answer, then drops the oldest turns until the rest fits.
fn fit(mut turns: Vec<(String, String)>) -> Vec<(String, String)> {
    for (_, answer) in &mut turns {
        if answer.chars().count() > CONTEXT_ANSWER_CHARS {
            *answer = answer
                .chars()
                .take(CONTEXT_ANSWER_CHARS)
                .collect::<String>()
                + "…";
        }
    }
    let size = |t: &[(String, String)]| {
        t.iter()
            .map(|(q, a)| q.chars().count() + a.chars().count())
            .sum::<usize>()
    };
    while turns.len() > 1 && size(&turns) > CONTEXT_TOTAL_CHARS {
        turns.remove(0);
    }
    turns
}

pub async fn begin_turn(
    pool: &PgPool,
    thread: Uuid,
    run: Uuid,
    prompt: &str,
) -> Result<(), AppError> {
    sqlx::query("insert into agent_thread_turns (run_id, thread_id, prompt) values ($1, $2, $3)")
        .bind(run)
        .bind(thread)
        .bind(prompt)
        .execute(pool)
        .await?;
    sqlx::query("update agent_threads set updated_at = now() where id = $1")
        .bind(thread)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn end_turn(
    pool: &PgPool,
    run: Uuid,
    answer: &str,
    ending: Ending,
) -> Result<(), AppError> {
    sqlx::query("update agent_thread_turns set answer = $2, status = $3 where run_id = $1")
        .bind(run)
        .bind(answer)
        .bind(ending.as_str())
        .execute(pool)
        .await?;
    sqlx::query("update agent_threads set updated_at = now() where id = (select thread_id from agent_thread_turns where run_id = $1)")
        .bind(run)
        .execute(pool)
        .await?;
    Ok(())
}

/// At start-up, nothing is live yet: every turn still marked running, other than those about to be carried on, was cut off
/// by a stop and is closed as stopped with whatever answer it has.
pub async fn stop_unfinished_except(pool: &PgPool, keep: &[Uuid]) -> Result<u64, AppError> {
    let done = sqlx::query(
        "update agent_thread_turns set status = 'stopped' where status = 'running' and not (run_id = any($1))",
    )
    .bind(keep)
    .execute(pool)
    .await?;
    Ok(done.rows_affected())
}

/// Escapes `%`, `_` and `\` so a search for them finds them.
fn like_pattern(query: &str) -> String {
    let mut out = String::from("%");
    for c in query.chars() {
        if matches!(c, '%' | '_' | '\\') {
            out.push('\\');
        }
        out.push(c);
    }
    out.push('%');
    out
}

/// Threads, pinned first then latest first. `query` matches the title or any question or answer in the thread.
pub async fn list(
    pool: &PgPool,
    query: Option<&str>,
    archived: bool,
) -> Result<Vec<ThreadRow>, AppError> {
    let pattern = query
        .map(str::trim)
        .filter(|q| !q.is_empty())
        .map(like_pattern);
    let rows = sqlx::query_as(
        "select t.id, t.title, t.pinned, (t.archived_at is not null) as archived, t.updated_at,
                (select count(*) from agent_thread_turns u where u.thread_id = t.id) as turns
         from agent_threads t
         where (t.archived_at is not null) = $1
           and ($2::text is null or t.title ilike $2 or exists (
                 select 1 from agent_thread_turns u
                 where u.thread_id = t.id and (u.prompt ilike $2 or u.answer ilike $2)))
         order by t.pinned desc, t.updated_at desc
         limit 200",
    )
    .bind(archived)
    .bind(pattern)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn get(
    pool: &PgPool,
    thread: Uuid,
) -> Result<Option<(ThreadRow, Vec<TurnRow>)>, AppError> {
    let head: Option<ThreadRow> = sqlx::query_as(
        "select t.id, t.title, t.pinned, (t.archived_at is not null) as archived, t.updated_at,
                (select count(*) from agent_thread_turns u where u.thread_id = t.id) as turns
         from agent_threads t where t.id = $1",
    )
    .bind(thread)
    .fetch_optional(pool)
    .await?;
    let Some(head) = head else { return Ok(None) };
    let turns = sqlx::query_as(
        "select run_id, prompt, answer, status, created_at from agent_thread_turns where thread_id = $1 order by created_at",
    )
    .bind(thread)
    .fetch_all(pool)
    .await?;
    Ok(Some((head, turns)))
}

/// Applies `patch`; false when there is no such thread.
pub async fn update(pool: &PgPool, thread: Uuid, patch: Patch) -> Result<bool, AppError> {
    let title = patch
        .title
        .as_deref()
        .map(|t| t.trim().chars().take(MAX_TITLE_CHARS).collect::<String>());
    let done = sqlx::query(
        "update agent_threads set
            title = coalesce($2, title),
            pinned = coalesce($3, pinned),
            archived_at = case when $4::boolean is null then archived_at when $4 then coalesce(archived_at, now()) else null end
         where id = $1",
    )
    .bind(thread)
    .bind(title)
    .bind(patch.pinned)
    .bind(patch.archived)
    .execute(pool)
    .await?;
    Ok(done.rows_affected() > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_title_is_the_first_line_cut_at_a_word() {
        assert_eq!(
            title_from("\n  Plan the queue series\nmore"),
            "Plan the queue series"
        );
        let long = "word ".repeat(40);
        let title = title_from(&long);
        assert!(title.chars().count() <= MAX_TITLE_CHARS + 1);
        assert!(title.ends_with('…'));
        assert!(!title.contains("wor…"), "cut at a word: {title}");
    }

    #[test]
    fn the_oldest_turns_go_first_when_the_context_is_too_big() {
        let big = "x".repeat(CONTEXT_ANSWER_CHARS);
        let turns: Vec<_> = (0..10).map(|n| (format!("q{n}"), big.clone())).collect();
        let kept = fit(turns);
        assert!(kept.len() < 10);
        assert_eq!(kept.last().map(|t| t.0.as_str()), Some("q9"));
        let total: usize = kept
            .iter()
            .map(|(q, a)| q.chars().count() + a.chars().count())
            .sum();
        assert!(total <= CONTEXT_TOTAL_CHARS + 10);
    }

    #[test]
    fn like_wildcards_in_a_search_are_taken_literally() {
        assert_eq!(like_pattern("50%_x"), "%50\\%\\_x%");
    }
}
