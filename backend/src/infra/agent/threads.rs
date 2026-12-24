//! The assistant's conversations (docs/AGENT-PLAN.md §41): create, continue, list, search, rename, pin and archive.
//! A thread is a list of turns, one per run. Plain `sqlx` queries over migration 0082's tables.

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::findings::TookIn;
use super::given::Given;
use super::memory_scope::Scope;
use super::{thread_clear, waiting};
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
    /// What it was started over: `series` or `document` with its slug; none for one about the site.
    pub about_scope: Option<String>,
    pub about_ref: Option<String>,
    /// How its last turn ended (`running`, `finished`, `failed` or `stopped`); none while it has no turn.
    pub last_status: Option<String>,
    /// Whether a change it proposed still waits for the owner.
    pub waiting: bool,
    /// Whether the owner paused it: what waits to be started in it holds until they go on.
    pub paused: bool,
    /// Whether a message of it waits to be started.
    pub in_line: bool,
}

/// How a conversation stands, as the list shows it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Standing {
    /// A run is working on it now.
    Running,
    /// It is held: by the owner's Pause, or until there is budget again.
    Paused,
    /// A message of it waits for its turn.
    Queued,
    /// Something in it waits for the owner's yes or no.
    NeedsYou,
    /// Its last answer is less than a day old.
    Done,
    /// Its last run ended without an answer.
    Failed,
    /// Nothing is going on.
    Idle,
}

/// What a live run of a conversation is doing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Live {
    pub waiting: bool,
    pub held: bool,
}

/// How long an answer counts as just finished.
const FRESH: time::Duration = time::Duration::hours(24);

impl ThreadRow {
    /// How the conversation stands at `now`, given its live run if it has one.
    pub fn standing(&self, live: Option<Live>, now: OffsetDateTime) -> Standing {
        match live {
            Some(Live { waiting: true, .. }) => Standing::NeedsYou,
            // The owner's own Pause shows at once, though the run holds only at its next step.
            Some(Live { held, .. }) if held || self.paused => Standing::Paused,
            Some(_) => Standing::Running,
            None if self.waiting => Standing::NeedsYou,
            None if self.paused => Standing::Paused,
            None if self.in_line => Standing::Queued,
            None => match self.last_status.as_deref() {
                Some("failed") => Standing::Failed,
                Some("finished") if now - self.updated_at < FRESH => Standing::Done,
                _ => Standing::Idle,
            },
        }
    }

    /// What the conversation is about, when it was started over a post or a series.
    pub fn about(&self) -> Option<Scope> {
        Scope::from_stored(self.about_scope.as_deref()?, self.about_ref.as_deref())
    }
}

/// The columns every reading of a conversation adds about how it stands.
const STANDING_COLUMNS: &str = "t.about_scope, t.about_ref,
    (select u.status from agent_thread_turns u where u.thread_id = t.id order by u.created_at desc limit 1) as last_status,
    exists (select 1 from agent_proposals p join agent_thread_turns u on u.run_id = p.run_id
            where u.thread_id = t.id and p.state = 'pending') as waiting,
    t.paused_at is not null as paused,
    exists (select 1 from agent_waiting_messages w where w.thread_id = t.id and w.problem is null) as in_line";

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
    /// Whether its run held text people outside wrote, which the answer may repeat. Known once the turn has ended.
    pub outside_text: bool,
    /// The posts it offered covers for, by slug.
    pub covers: Vec<String>,
    /// Whether its run changed something, so that only those are asked for their list of changes.
    pub changed: bool,
    /// The turns asked at this same point, oldest first, this one among them: more than one when the owner went another way.
    pub versions: Vec<Uuid>,
    /// What the model was given besides the question; empty for a turn from before this was kept.
    #[sqlx(json)]
    pub given: Vec<Given>,
    /// The files that went with the question.
    #[sqlx(skip)]
    pub files: Vec<super::files::FileRow>,
}

/// Where a new turn goes in its conversation.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Place {
    /// After the last turn shown.
    End,
    /// After this turn, leaving the ones that followed it for another way.
    After(Uuid),
    /// Another version of this turn: it follows what that turn followed.
    InsteadOf(Uuid),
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
    /// Hold what waits to be started in it, or let it go on.
    pub paused: Option<bool>,
    /// What to leave out of what the model is given from now on, by name; the whole list.
    pub left_out: Option<Vec<String>>,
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

/// Starts a conversation that goes on from where `thread` stands, its last answered turn, and leaves `thread` as it is. The two
/// share the turns so far, so nothing is stored twice. `None` when there is no such conversation or nothing in it to go on from.
pub async fn copy(pool: &PgPool, thread: Uuid) -> Result<Option<Uuid>, AppError> {
    let original: Option<(String, Option<Uuid>)> = sqlx::query_as(
        "select h.title, (select t.run_id from agent_thread_turns t
                          where t.run_id in (select w.run_id from agent_turns_to(h.tip_run) w) and t.status <> 'running'
                          order by t.created_at desc, t.run_id desc limit 1)
         from agent_threads h where h.id = $1 and h.deleted_at is null",
    )
    .bind(thread)
    .fetch_optional(pool)
    .await?;
    let Some((title, Some(last))) = original else {
        return Ok(None);
    };
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into agent_threads (id, title, about_scope, about_ref, left_out, summary, summary_through, tip_run)
         select $2, $3, about_scope, about_ref, left_out, summary, summary_through, $4 from agent_threads where id = $1",
    )
    .bind(thread)
    .bind(id)
    .bind(copy_title(&title))
    .bind(last)
    .execute(pool)
    .await?;
    Ok(Some(id))
}

const COPY_MARK: &str = " (copy)";

fn copy_title(title: &str) -> String {
    let title = title.strip_suffix(COPY_MARK).unwrap_or(title);
    let room = MAX_TITLE_CHARS - COPY_MARK.len();
    format!(
        "{}{COPY_MARK}",
        title.chars().take(room).collect::<String>().trim_end()
    )
}

/// Removes a conversation that was opened for a message that never started, when nothing else is in it.
pub async fn remove_empty(
    executor: impl sqlx::PgExecutor<'_>,
    thread: Uuid,
) -> Result<(), AppError> {
    sqlx::query(
        "delete from agent_threads h where h.id = $1 and h.tip_run is null
         and not exists (select 1 from agent_thread_turns where thread_id = h.id)
         and not exists (select 1 from agent_waiting_messages where thread_id = h.id)",
    )
    .bind(thread)
    .execute(executor)
    .await?;
    Ok(())
}

/// Holds what waits to be started in a conversation, or lets it go on.
pub async fn set_paused(pool: &PgPool, thread: Uuid, paused: bool) -> Result<(), AppError> {
    let patch = Patch {
        paused: Some(paused),
        ..Patch::default()
    };
    update(pool, thread, patch).await?;
    Ok(())
}

/// Notes what a conversation is about, the first time it is asked over something.
pub async fn set_about(pool: &PgPool, thread: Uuid, about: &Scope) -> Result<(), AppError> {
    let Some(reference) = about.reference() else {
        return Ok(());
    };
    sqlx::query(
        "update agent_threads set about_scope = $2, about_ref = $3 where id = $1 and about_ref is null",
    )
    .bind(thread)
    .bind(about.kind())
    .bind(reference)
    .execute(pool)
    .await?;
    Ok(())
}

/// What a conversation is about; none for one about the site.
pub async fn about(pool: &PgPool, thread: Uuid) -> Result<Option<Scope>, AppError> {
    let stored: Option<(Option<String>, Option<String>)> =
        sqlx::query_as("select about_scope, about_ref from agent_threads where id = $1")
            .bind(thread)
            .fetch_optional(pool)
            .await?;
    Ok(stored.and_then(|(kind, slug)| Scope::from_stored(&kind?, slug.as_deref())))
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

/// The owner's own messages that lead to the turn `last`, itself included, oldest first: what an interview's draft may be
/// written from.
pub async fn said(pool: &PgPool, last: Option<Uuid>) -> Result<Vec<String>, AppError> {
    Ok(sqlx::query_scalar(
        "select prompt from agent_thread_turns where run_id in (select run_id from agent_turns_to($1))
         order by created_at, run_id",
    )
    .bind(last)
    .fetch_all(pool)
    .await?)
}

/// The turn a new one at `place` follows (`Some(None)`: it is the first). `None` when `place` names a turn of another
/// conversation, or one that is gone.
pub async fn turn_before(
    pool: &PgPool,
    thread: Uuid,
    place: Place,
) -> Result<Option<Option<Uuid>>, AppError> {
    let query = match place {
        Place::End => "select tip_run from agent_threads where id = $1 and $2::uuid is null",
        Place::After(_) => "select run_id from agent_turns_of($1) where run_id = $2",
        Place::InsteadOf(_) => {
            "select after_run from agent_thread_turns
             where run_id = $2 and run_id in (select w.run_id from agent_turns_of($1) w)"
        }
    };
    let named = match place {
        Place::End => None,
        Place::After(run) | Place::InsteadOf(run) => Some(run),
    };
    Ok(sqlx::query_scalar(query)
        .bind(thread)
        .bind(named)
        .fetch_optional(pool)
        .await?)
}

/// What the owner took out of the conversation's context, by name.
pub async fn left_out(pool: &PgPool, thread: Uuid) -> Result<Vec<String>, AppError> {
    Ok(
        sqlx::query_scalar("select left_out from agent_threads where id = $1")
            .bind(thread)
            .fetch_optional(pool)
            .await?
            .unwrap_or_default(),
    )
}

/// Adds a turn at the end of the conversation.
pub async fn begin_turn(
    pool: &PgPool,
    thread: Uuid,
    run: Uuid,
    prompt: &str,
) -> Result<(), AppError> {
    let before = turn_before(pool, thread, Place::End).await?.flatten();
    begin_turn_after(pool, thread, run, before, prompt, &[]).await
}

/// Adds a turn after `before`, with what the model is given for it, and makes it the one the conversation ends at. Turns that
/// already follow `before` stay, as another way the conversation went.
pub async fn begin_turn_after(
    pool: &PgPool,
    thread: Uuid,
    run: Uuid,
    before: Option<Uuid>,
    prompt: &str,
    given: &[Given],
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    sqlx::query(
        "insert into agent_thread_turns (run_id, thread_id, after_run, prompt, given) values ($1, $2, $3, $4, $5)",
    )
    .bind(run)
    .bind(thread)
    .bind(before)
    .bind(prompt)
    .bind(serde_json::to_value(given).unwrap_or_default())
    .execute(&mut *tx)
    .await?;
    sqlx::query("update agent_threads set updated_at = now(), tip_run = $2 where id = $1")
        .bind(thread)
        .bind(run)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

/// The newest turn of the conversation that came after `run`, or `run` itself. `None` when it is not one of its turns.
async fn end_through(pool: &PgPool, thread: Uuid, run: Uuid) -> Result<Option<Uuid>, AppError> {
    Ok(sqlx::query_scalar(
        "with recursive held as materialized (
             select t.run_id, t.after_run, t.created_at from agent_thread_turns t
             where t.run_id in (select w.run_id from agent_turns_of($1) w)
         ), below as (
             select run_id, created_at from held where run_id = $2
             union all
             select t.run_id, t.created_at from held t join below b on t.after_run = b.run_id
         )
         select run_id from below order by created_at desc, run_id desc limit 1",
    )
    .bind(thread)
    .bind(run)
    .fetch_optional(pool)
    .await?)
}

/// Shows the way of the conversation that goes through `run`, to its newest turn. False when `run` is not one of its turns.
pub async fn show(pool: &PgPool, thread: Uuid, run: Uuid) -> Result<bool, AppError> {
    let Some(end) = end_through(pool, thread, run).await? else {
        return Ok(false);
    };
    let done = sqlx::query("update agent_threads set tip_run = $2 where id = $1")
        .bind(thread)
        .bind(end)
        .execute(pool)
        .await?;
    Ok(done.rows_affected() > 0)
}

/// One way a conversation went from a point where it went more than one.
#[derive(Debug, Serialize)]
pub struct Way {
    /// The turn it starts with, as `versions` names it.
    pub run_id: Uuid,
    /// That turn and what followed it, oldest first.
    pub turns: Vec<TurnRow>,
}

/// Every way the conversation went at the turn of `run`, the oldest first. Empty when `run` is not one of its turns.
pub async fn ways(pool: &PgPool, thread: Uuid, run: Uuid) -> Result<Vec<Way>, AppError> {
    let starts: Vec<Uuid> = sqlx::query_scalar(
        "select t.run_id from agent_thread_turns t
         where t.run_id in (select w.run_id from agent_turns_of($1) w)
           and exists (select 1 from agent_thread_turns here where here.run_id = $2 and here.after_run is not distinct from t.after_run)
           and $2 in (select w.run_id from agent_turns_of($1) w)
         order by t.created_at, t.run_id",
    )
    .bind(thread)
    .bind(run)
    .fetch_all(pool)
    .await?;
    let mut ways = Vec::with_capacity(starts.len());
    for start in starts {
        let end = end_through(pool, thread, start).await?;
        let turns = turns_to(pool, thread, end).await?;
        ways.push(Way {
            run_id: start,
            turns: turns
                .into_iter()
                .skip_while(|turn| turn.run_id != start)
                .collect(),
        });
    }
    Ok(ways)
}

pub async fn end_turn(
    pool: &PgPool,
    run: Uuid,
    answer: &str,
    ending: Ending,
    took_in: &TookIn,
) -> Result<(), AppError> {
    sqlx::query(
        "update agent_thread_turns set answer = $2, status = $3, findings = $4, outside_text = $5, covers = $6 where run_id = $1",
    )
    .bind(run)
    .bind(answer)
    .bind(ending.as_str())
    .bind(serde_json::to_value(&took_in.findings).unwrap_or_default())
    .bind(took_in.outside_text)
    .bind(&took_in.covers)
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
        "select exists (select 1 from agent_thread_turns
                        where run_id in (select w.run_id from agent_turns_of($1) w) and outside_text)",
    )
    .bind(thread)
    .fetch_one(pool)
    .await?)
}

/// Takes back a turn whose run was never started, and the conversation when it was opened only for it, so nothing is left
/// that says it is still being answered. The conversation ends again where it did before the turn, when `ended_at` says so.
pub async fn withdraw_turn(
    pool: &PgPool,
    run: Uuid,
    opened: Option<Uuid>,
    ended_at: Option<Uuid>,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    sqlx::query("update agent_threads set tip_run = $2 where tip_run = $1")
        .bind(run)
        .bind(ended_at)
        .execute(&mut *tx)
        .await?;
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

/// Threads, pinned first then latest first. `query` matches the title or any question or answer in the thread. The preview is the
/// first 200 characters of the last answer (or question) and the hit is 200 characters from 50 before the match, whitespace folded.
pub async fn list(
    pool: &PgPool,
    query: Option<&str>,
    listing: Listing,
) -> Result<Vec<ThreadRow>, AppError> {
    rows(pool, query, listing, None).await
}

/// The conversations of `ids` among the current ones (not archived, not deleted), as the list shows them.
pub async fn list_of(pool: &PgPool, ids: &[Uuid]) -> Result<Vec<ThreadRow>, AppError> {
    rows(pool, None, Listing::Chats, Some(ids)).await
}

async fn rows(
    pool: &PgPool,
    query: Option<&str>,
    listing: Listing,
    only: Option<&[Uuid]>,
) -> Result<Vec<ThreadRow>, AppError> {
    let needle = query.map(str::trim).filter(|q| !q.is_empty());
    let pattern = needle.map(like_pattern);
    let listing = match listing {
        Listing::Chats => "chats",
        Listing::Archived => "archived",
        Listing::Deleted => "deleted",
    };
    Ok(sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "select t.id, t.title, t.pinned, (t.archived_at is not null) as archived, t.updated_at, {STANDING_COLUMNS},
                (select count(*) from agent_turns_of(t.id)) as turns,
                coalesce((select left(regexp_replace(coalesce(nullif(u.answer, ''), u.prompt), '\\s+', ' ', 'g'), 200)
                          from agent_thread_turns u where u.thread_id = t.id or u.run_id = t.tip_run
                          order by u.created_at desc limit 1), '') as preview,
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
           and ($4::uuid[] is null or t.id = any($4))
         order by t.pinned desc, t.updated_at desc
         limit 200",
    )))
    .bind(listing)
    .bind(pattern)
    .bind(needle)
    .bind(only)
    .fetch_all(pool)
    .await?)
}

/// Deletes for good the conversations that were deleted more than `keep_days` ago, with their turns; returns how many went.
/// Turns that a copy still goes on from are handed to the copy first.
pub async fn purge_deleted(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    let mut tx = pool.begin().await?;
    sqlx::query(
        "with gone as materialized (
             select id from agent_threads where deleted_at < now() - make_interval(days => $1)),
         heirs as (
             select distinct on (t.run_id) t.run_id, h.id
             from agent_threads h
             cross join lateral agent_turns_to(h.tip_run) w
             join agent_thread_turns t on t.run_id = w.run_id
             where exists (select 1 from gone) and h.id not in (select id from gone) and t.thread_id in (select id from gone)
             order by t.run_id, h.created_at)
         update agent_thread_turns t set thread_id = heirs.id from heirs where t.run_id = heirs.run_id",
    )
    .bind(keep_days)
    .execute(&mut *tx)
    .await?;
    let gone = sqlx::query(
        "delete from agent_threads where deleted_at < now() - make_interval(days => $1)",
    )
    .bind(keep_days)
    .execute(&mut *tx)
    .await?
    .rows_affected();
    tx.commit().await?;
    Ok(gone)
}

/// The most a note on a wrong answer keeps.
const MAX_FLAG_NOTE_CHARS: usize = 1_000;

/// The turns of the conversation that lead to `end`, itself included, oldest first.
async fn turns_to(
    pool: &PgPool,
    thread: Uuid,
    end: Option<Uuid>,
) -> Result<Vec<TurnRow>, AppError> {
    let mut turns: Vec<TurnRow> = sqlx::query_as(
        "select t.run_id, t.prompt, t.answer, t.status, t.created_at, (t.flagged_at is not null) as flagged, t.flag_note, t.outside_text, t.covers, t.given,
                exists(select 1 from action_journal j where j.run_id = t.run_id) as changed,
                array(select v.run_id from agent_thread_turns v
                      where v.run_id in (select w.run_id from agent_turns_of($1) w)
                        and v.after_run is not distinct from t.after_run
                      order by v.created_at, v.run_id) as versions
         from agent_thread_turns t
         where t.run_id in (select w.run_id from agent_turns_to($2) w)
         order by t.created_at, t.run_id",
    )
    .bind(thread)
    .bind(end)
    .fetch_all(pool)
    .await?;
    let mut files = super::files::of_thread(pool, thread).await?;
    for turn in &mut turns {
        turn.files = files.remove(&turn.run_id).unwrap_or_default();
    }
    Ok(turns)
}

/// A conversation with the turns of the way it now goes, oldest first.
pub async fn get(
    pool: &PgPool,
    thread: Uuid,
) -> Result<Option<(ThreadRow, Vec<TurnRow>)>, AppError> {
    let head: Option<ThreadRow> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "select t.id, t.title, t.pinned, (t.archived_at is not null) as archived, t.updated_at, {STANDING_COLUMNS},
                (select count(*) from agent_turns_of(t.id)) as turns,
                '' as preview, null::text as hit
         from agent_threads t where t.id = $1 and t.deleted_at is null",
    )))
    .bind(thread)
    .fetch_optional(pool)
    .await?;
    let Some(head) = head else { return Ok(None) };
    let tip: Option<Uuid> = sqlx::query_scalar("select tip_run from agent_threads where id = $1")
        .bind(thread)
        .fetch_one(pool)
        .await?;
    let turns = turns_to(pool, thread, tip).await?;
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

/// Applies `patch`; false when there is no such thread. Bringing a deleted one back also puts back what clearing it set
/// aside (`thread_clear`).
pub async fn update(pool: &PgPool, thread: Uuid, patch: Patch) -> Result<bool, AppError> {
    let title = patch
        .title
        .as_deref()
        .map(|t| t.trim().chars().take(MAX_TITLE_CHARS).collect::<String>());
    let mut tx = pool.begin().await?;
    let done = sqlx::query(
        "update agent_threads set
            title = coalesce($2, title),
            pinned = coalesce($3, pinned),
            archived_at = case when $4::boolean is null then archived_at when $4 then coalesce(archived_at, now()) else null end,
            deleted_at = case when $5::boolean is null then deleted_at when $5 then coalesce(deleted_at, now()) else null end,
            left_out = coalesce($6, left_out),
            paused_at = case when $7::boolean is null then paused_at when $7 then coalesce(paused_at, now()) else null end
         where id = $1",
    )
    .bind(thread)
    .bind(title)
    .bind(patch.pinned)
    .bind(patch.archived)
    .bind(patch.deleted)
    .bind(patch.left_out)
    .bind(patch.paused)
    .execute(&mut *tx)
    .await?;
    match patch.deleted {
        Some(false) => thread_clear::undo(&mut tx, thread).await?,
        Some(true) => waiting::hold_for_deleted(&mut tx, thread).await?,
        None => {}
    }
    tx.commit().await?;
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
    fn a_conversation_stands_as_its_live_run_does_and_then_as_its_last_turn_ended() {
        let now = OffsetDateTime::UNIX_EPOCH + time::Duration::days(10);
        let row = |last: &str, waiting: bool, hours_ago: i64| ThreadRow {
            id: Uuid::nil(),
            title: String::new(),
            pinned: false,
            archived: false,
            turns: 1,
            updated_at: now - time::Duration::hours(hours_ago),
            preview: String::new(),
            hit: None,
            about_scope: None,
            about_ref: None,
            last_status: Some(last.to_owned()),
            waiting,
            paused: false,
            in_line: false,
        };
        let live = |waiting, held| Some(Live { waiting, held });

        let running = row("running", false, 0);
        assert_eq!(running.standing(live(false, false), now), Standing::Running);
        assert_eq!(running.standing(live(false, true), now), Standing::Paused);
        assert_eq!(running.standing(live(true, true), now), Standing::NeedsYou);
        let ended = |last, waiting, hours| row(last, waiting, hours).standing(None, now);
        assert_eq!(ended("finished", true, 100), Standing::NeedsYou);
        assert_eq!(ended("finished", false, 1), Standing::Done);
        assert_eq!(ended("finished", false, 25), Standing::Idle);
        assert_eq!(ended("failed", false, 100), Standing::Failed);
        assert_eq!(ended("stopped", false, 1), Standing::Idle);

        let mut held = row("finished", false, 1);
        held.in_line = true;
        assert_eq!(held.standing(None, now), Standing::Queued);
        assert_eq!(
            held.standing(live(false, false), now),
            Standing::Running,
            "the answer before it comes first"
        );
        held.paused = true;
        assert_eq!(held.standing(None, now), Standing::Paused);
        assert_eq!(
            held.standing(live(false, false), now),
            Standing::Paused,
            "the owner paused it, though its run is still on the step it was at"
        );
    }

    #[test]
    fn a_copy_of_a_copy_is_not_named_twice() {
        assert_eq!(copy_title("Plan the series"), "Plan the series (copy)");
        assert_eq!(
            copy_title("Plan the series (copy)"),
            "Plan the series (copy)"
        );
        assert_eq!(copy_title(&"x".repeat(80)).chars().count(), MAX_TITLE_CHARS);
    }

    #[test]
    fn like_wildcards_in_a_search_are_taken_literally() {
        assert_eq!(like_pattern("50%_x"), "%50\\%\\_x%");
    }
}
