//! The assistant's conversations (docs/AGENT-PLAN.md §41): create, continue, list, search, rename, pin and archive.
//! A thread is a list of turns, one per run. Plain `sqlx` queries over migration 0082's tables.

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::findings::{self, Finding};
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
const CONTEXT_TURNS: i64 = 40;
/// The newest turns are shown whole, with what their tools found; older ones are shortened to a line or two.
const FULL_TURNS: usize = 4;
const CONTEXT_ANSWER_CHARS: usize = 4_000;
const SUMMARY_QUESTION_CHARS: usize = 160;
const SUMMARY_ANSWER_CHARS: usize = 240;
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

/// What the model is shown of earlier turns, oldest first, as (question, answer) pairs within a total size. The newest turns
/// are whole and carry what their tools found; older ones are shortened rather than dropped, so a long thread keeps its
/// thread. Turns that were stopped or failed are not shown: half an answer would read as the assistant's own words.
pub async fn context(pool: &PgPool, thread: Uuid) -> Result<Vec<(String, String)>, AppError> {
    let rows: Vec<(String, String, serde_json::Value)> = sqlx::query_as(
        "select prompt, answer, findings from agent_thread_turns
         where thread_id = $1 and status = 'finished' and answer is not null and answer <> ''
         order by created_at desc limit $2",
    )
    .bind(thread)
    .bind(CONTEXT_TURNS)
    .fetch_all(pool)
    .await?;
    let turns = rows
        .into_iter()
        .rev()
        .map(|(question, answer, findings)| Earlier {
            question,
            answer,
            findings: serde_json::from_value(findings).unwrap_or_default(),
        })
        .collect();
    Ok(fit(turns))
}

/// A finished turn as read back for the model.
struct Earlier {
    question: String,
    answer: String,
    findings: Vec<Finding>,
}

fn shortened(text: &str, limit: usize) -> String {
    if text.chars().count() <= limit {
        return text.to_owned();
    }
    format!("{}…", text.chars().take(limit).collect::<String>())
}

/// Shows the newest turns whole and shortens the rest, then drops the oldest until it all fits.
fn fit(turns: Vec<Earlier>) -> Vec<(String, String)> {
    let whole_from = turns.len().saturating_sub(FULL_TURNS);
    let mut shown: Vec<(String, String)> = turns
        .into_iter()
        .enumerate()
        .map(|(position, turn)| {
            if position < whole_from {
                (
                    shortened(&turn.question, SUMMARY_QUESTION_CHARS),
                    format!(
                        "(an earlier turn, shortened) {}",
                        shortened(&turn.answer, SUMMARY_ANSWER_CHARS)
                    ),
                )
            } else {
                let mut answer = shortened(&turn.answer, CONTEXT_ANSWER_CHARS);
                if let Some(note) = findings::as_note(&turn.findings) {
                    answer.push_str("\n\n");
                    answer.push_str(&note);
                }
                (turn.question, answer)
            }
        })
        .collect();
    let size = |turns: &[(String, String)]| {
        turns
            .iter()
            .map(|(q, a)| q.chars().count() + a.chars().count())
            .sum::<usize>()
    };
    while shown.len() > 1 && size(&shown) > CONTEXT_TOTAL_CHARS {
        shown.remove(0);
    }
    shown
}

/// The conversation a run is a turn of.
pub async fn thread_of(pool: &PgPool, run: Uuid) -> Result<Option<Uuid>, AppError> {
    Ok(
        sqlx::query_scalar("select thread_id from agent_thread_turns where run_id = $1")
            .bind(run)
            .fetch_optional(pool)
            .await?,
    )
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
    findings: &[Finding],
) -> Result<(), AppError> {
    sqlx::query(
        "update agent_thread_turns set answer = $2, status = $3, findings = $4 where run_id = $1",
    )
    .bind(run)
    .bind(answer)
    .bind(ending.as_str())
    .bind(serde_json::to_value(findings).unwrap_or_default())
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

/// One past turn that matched a search, with the words around the match.
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Found {
    pub thread: Uuid,
    pub title: String,
    pub run: Uuid,
    pub asked: String,
    pub answer: String,
    #[serde(with = "time::serde::rfc3339")]
    pub at: OffsetDateTime,
}

/// The finished turns whose question or answer matches `query` (plain words, quoted phrases and `-` to leave a word out, as the
/// owner would type them into a search box), best match first, with the matching words marked as `[word]`. A turn that was
/// stopped or failed is not searched: half an answer would read as something the assistant said.
pub async fn search(pool: &PgPool, query: &str, limit: i64) -> Result<Vec<Found>, AppError> {
    let query = query.trim();
    if query.is_empty() {
        return Ok(Vec::new());
    }
    const MARKS: &str = "StartSel=[, StopSel=], MaxFragments=2, MaxWords=30, MinWords=10";
    Ok(sqlx::query_as(
        "select t.id as thread, t.title, u.run_id as run,
                ts_headline('english', u.prompt, q.query, 'StartSel=[, StopSel=], MaxWords=30, MinWords=10') as asked,
                ts_headline('english', coalesce(u.answer, ''), q.query, $3) as answer,
                u.created_at as at
         from agent_thread_turns u
         join agent_threads t on t.id = u.thread_id,
         websearch_to_tsquery('english', $1) as q(query)
         where u.status = 'finished' and u.search_tsv @@ q.query
         order by ts_rank(u.search_tsv, q.query) desc, u.created_at desc
         limit $2",
    )
    .bind(query)
    .bind(limit.clamp(1, 20))
    .bind(MARKS)
    .fetch_all(pool)
    .await?)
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

    fn turn(n: usize, answer: &str) -> Earlier {
        Earlier {
            question: format!("q{n}"),
            answer: answer.to_owned(),
            findings: Vec::new(),
        }
    }

    #[test]
    fn older_turns_are_shortened_not_dropped_and_the_newest_stay_whole() {
        let long = "x".repeat(1_000);
        let turns: Vec<_> = (0..8).map(|n| turn(n, &long)).collect();

        let shown = fit(turns);

        assert_eq!(shown.len(), 8, "a thread of eight turns loses none");
        assert!(shown[0].1.chars().count() < 300, "the oldest is a summary");
        assert_eq!(shown[7].1, long, "the newest is whole");
    }

    #[test]
    fn the_newest_turn_carries_what_its_tools_found() {
        let mut last = turn(0, "Two posts match.");
        last.findings = vec![Finding {
            tool: "admin.find".into(),
            found: r#"{"posts":["wal","raft"]}"#.into(),
        }];

        let shown = fit(vec![last]);

        assert!(shown[0].1.starts_with("Two posts match."));
        assert!(shown[0].1.contains("admin.find") && shown[0].1.contains("raft"));
    }

    #[test]
    fn the_oldest_turns_go_first_when_even_the_shortened_context_is_too_big() {
        let big = "x".repeat(CONTEXT_ANSWER_CHARS);
        let turns: Vec<_> = (0..CONTEXT_TURNS as usize).map(|n| turn(n, &big)).collect();

        let shown = fit(turns);

        let total: usize = shown
            .iter()
            .map(|(q, a)| q.chars().count() + a.chars().count())
            .sum();
        assert!(total <= CONTEXT_TOTAL_CHARS);
        assert_eq!(shown.last().map(|t| t.0.as_str()), Some("q39"));
    }

    #[test]
    fn like_wildcards_in_a_search_are_taken_literally() {
        assert_eq!(like_pattern("50%_x"), "%50\\%\\_x%");
    }
}
