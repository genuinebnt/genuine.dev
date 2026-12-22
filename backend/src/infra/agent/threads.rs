//! The assistant's conversations (docs/AGENT-PLAN.md §41): create, continue, list, search, rename, pin and archive.
//! A thread is a list of turns, one per run. Plain `sqlx` queries over migration 0082's tables.

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::findings::TookIn;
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
    /// Where the list is shown with it: the start of the last answer (or question, when it has none yet), one line.
    pub preview: String,
    /// The words around the search match in the newest turn that has one; none when nothing was searched or only the title matched.
    pub hit: Option<String>,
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
    /// The owner marked the answer wrong.
    pub flagged: bool,
    /// What they said was wrong with it; empty when they said nothing.
    pub flag_note: String,
    /// The files that went with the question.
    #[sqlx(skip)]
    pub files: Vec<super::files::FileRow>,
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
    pub deleted: Option<bool>,
}

/// Which conversations the history list shows.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Listing {
    #[default]
    Chats,
    Archived,
    Deleted,
}

/// Deleted conversations stay this long before the daily trim removes them.
pub const DELETED_KEEP_DAYS: i32 = 30;

const MAX_TITLE_CHARS: usize = 80;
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
    Ok(sqlx::query_scalar(
        "select exists (select 1 from agent_threads where id = $1 and deleted_at is null)",
    )
    .bind(thread)
    .fetch_one(pool)
    .await?)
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

/// The owner's own messages of a conversation, oldest first: what an interview's draft may be written from.
pub async fn said(pool: &PgPool, thread: Uuid) -> Result<Vec<String>, AppError> {
    Ok(sqlx::query_scalar(
        "select prompt from agent_thread_turns where thread_id = $1 order by created_at, run_id",
    )
    .bind(thread)
    .fetch_all(pool)
    .await?)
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
    took_in: &TookIn,
) -> Result<(), AppError> {
    sqlx::query(
        "update agent_thread_turns set answer = $2, status = $3, findings = $4, outside_text = $5 where run_id = $1",
    )
    .bind(run)
    .bind(answer)
    .bind(ending.as_str())
    .bind(serde_json::to_value(&took_in.findings).unwrap_or_default())
    .bind(took_in.outside_text)
    .execute(pool)
    .await?;
    sqlx::query("update agent_threads set updated_at = now() where id = (select thread_id from agent_thread_turns where run_id = $1)")
        .bind(run)
        .execute(pool)
        .await?;
    Ok(())
}

/// Whether any turn of the thread held text people outside wrote. A turn that was stopped counts: a summary or a proposal of
/// it may still be shown to the next one.
pub async fn holds_outside_text(pool: &PgPool, thread: Uuid) -> Result<bool, AppError> {
    Ok(sqlx::query_scalar(
        "select exists (select 1 from agent_thread_turns where thread_id = $1 and outside_text)",
    )
    .bind(thread)
    .fetch_one(pool)
    .await?)
}

/// Takes back a turn whose run was never started, and the conversation when it was opened only for it, so nothing is left
/// that says it is still being answered.
pub async fn withdraw_turn(pool: &PgPool, run: Uuid, opened: Option<Uuid>) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    sqlx::query("delete from agent_thread_turns where run_id = $1 and status = 'running'")
        .bind(run)
        .execute(&mut *tx)
        .await?;
    if let Some(thread) = opened {
        sqlx::query(
            "delete from agent_threads t where t.id = $1
             and not exists (select 1 from agent_thread_turns where thread_id = t.id)",
        )
        .bind(thread)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

/// At start-up, nothing is live yet: every turn still marked running, other than those about to be carried on, was cut off
/// by a stop and is closed as stopped with whatever answer it has.
pub async fn stop_unfinished_except(pool: &PgPool, keep: &[Uuid]) -> Result<u64, AppError> {
    let done = sqlx::query(
        "update agent_thread_turns set status = 'stopped', outside_text = true where status = 'running' and not (run_id = any($1))",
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
    /// Whether the turn's run held text people outside wrote, which these words may repeat.
    pub outside_text: bool,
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
                u.created_at as at, u.outside_text
         from agent_thread_turns u
         join agent_threads t on t.id = u.thread_id,
         websearch_to_tsquery('english', $1) as q(query)
         where u.status = 'finished' and t.deleted_at is null and u.search_tsv @@ q.query
         order by ts_rank(u.search_tsv, q.query) desc, u.created_at desc
         limit $2",
    )
    .bind(query)
    .bind(limit.clamp(1, 20))
    .bind(MARKS)
    .fetch_all(pool)
    .await?)
}

/// Threads, pinned first then latest first. `query` matches the title or any question or answer in the thread. The preview is the
/// first 200 characters of the last answer (or question) and the hit is 200 characters from 50 before the match, whitespace folded.
pub async fn list(
    pool: &PgPool,
    query: Option<&str>,
    listing: Listing,
) -> Result<Vec<ThreadRow>, AppError> {
    let needle = query.map(str::trim).filter(|q| !q.is_empty());
    let pattern = needle.map(like_pattern);
    let listing = match listing {
        Listing::Chats => "chats",
        Listing::Archived => "archived",
        Listing::Deleted => "deleted",
    };
    Ok(sqlx::query_as(
        "select t.id, t.title, t.pinned, (t.archived_at is not null) as archived, t.updated_at,
                (select count(*) from agent_thread_turns u where u.thread_id = t.id) as turns,
                coalesce((select left(regexp_replace(coalesce(nullif(u.answer, ''), u.prompt), '\\s+', ' ', 'g'), 200)
                          from agent_thread_turns u where u.thread_id = t.id order by u.created_at desc limit 1), '') as preview,
                (select regexp_replace(substring(v.txt from greatest(position(lower($3::text) in lower(v.txt)) - 50, 1) for 200), '\\s+', ' ', 'g')
                 from agent_thread_turns u, lateral (values (u.answer), (u.prompt)) v(txt)
                 where u.thread_id = t.id and $3::text is not null and v.txt is not null
                   and position(lower($3::text) in lower(v.txt)) > 0
                 order by u.created_at desc limit 1) as hit
         from agent_threads t
         where case $1::text
                 when 'deleted' then t.deleted_at is not null
                 when 'archived' then t.archived_at is not null and t.deleted_at is null
                 else t.archived_at is null and t.deleted_at is null end
           and ($2::text is null or t.title ilike $2 or exists (
                 select 1 from agent_thread_turns u
                 where u.thread_id = t.id and (u.prompt ilike $2 or u.answer ilike $2)))
         order by t.pinned desc, t.updated_at desc
         limit 200",
    )
    .bind(listing)
    .bind(pattern)
    .bind(needle)
    .fetch_all(pool)
    .await?)
}

/// Deletes for good the conversations that were deleted more than `keep_days` ago, with their turns; returns how many went.
pub async fn purge_deleted(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_threads where deleted_at < now() - make_interval(days => $1)",
    )
    .bind(keep_days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// The most a note on a wrong answer keeps.
const MAX_FLAG_NOTE_CHARS: usize = 1_000;

pub async fn get(
    pool: &PgPool,
    thread: Uuid,
) -> Result<Option<(ThreadRow, Vec<TurnRow>)>, AppError> {
    let head: Option<ThreadRow> = sqlx::query_as(
        "select t.id, t.title, t.pinned, (t.archived_at is not null) as archived, t.updated_at,
                (select count(*) from agent_thread_turns u where u.thread_id = t.id) as turns,
                '' as preview, null::text as hit
         from agent_threads t where t.id = $1 and t.deleted_at is null",
    )
    .bind(thread)
    .fetch_optional(pool)
    .await?;
    let Some(head) = head else { return Ok(None) };
    let mut turns: Vec<TurnRow> = sqlx::query_as(
        "select run_id, prompt, answer, status, created_at, (flagged_at is not null) as flagged, flag_note
         from agent_thread_turns where thread_id = $1 order by created_at",
    )
    .bind(thread)
    .fetch_all(pool)
    .await?;
    let mut files = super::files::of_thread(pool, thread).await?;
    for turn in &mut turns {
        turn.files = files.remove(&turn.run_id).unwrap_or_default();
    }
    Ok(Some((head, turns)))
}

/// Marks the answer of `run` wrong, with the owner's words about it (or none), or takes the mark back when `note` is `None`.
/// False when no turn belongs to `run`.
pub async fn flag_wrong(pool: &PgPool, run: Uuid, note: Option<&str>) -> Result<bool, AppError> {
    let note = note.map(|text| {
        text.trim()
            .chars()
            .take(MAX_FLAG_NOTE_CHARS)
            .collect::<String>()
    });
    let done = sqlx::query(
        "update agent_thread_turns
         set flagged_at = case when $2::text is null then null else coalesce(flagged_at, now()) end,
             flag_note = coalesce($2, '')
         where run_id = $1",
    )
    .bind(run)
    .bind(note)
    .execute(pool)
    .await?;
    Ok(done.rows_affected() > 0)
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
            archived_at = case when $4::boolean is null then archived_at when $4 then coalesce(archived_at, now()) else null end,
            deleted_at = case when $5::boolean is null then deleted_at when $5 then coalesce(deleted_at, now()) else null end
         where id = $1",
    )
    .bind(thread)
    .bind(title)
    .bind(patch.pinned)
    .bind(patch.archived)
    .bind(patch.deleted)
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
    fn like_wildcards_in_a_search_are_taken_literally() {
        assert_eq!(like_pattern("50%_x"), "%50\\%\\_x%");
    }
}
