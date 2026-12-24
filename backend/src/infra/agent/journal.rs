//! The action journal (docs/AGENT-PLAN.md §56): what the assistant changed, and how to take it back. A row is never edited
//! except to say it was undone; undoing adds a row that is the inverse, so redo is undoing the undo.

use agent_ports::stores::StoreFailed;
use serde::Serialize;
use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

/// One change.
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct Entry {
    pub id: Uuid,
    pub run_id: Option<Uuid>,
    /// The call or stored proposal that asked for the change, where it was written down. An undo has none.
    pub call_id: Option<String>,
    pub actor: String,
    pub tool: String,
    pub target_kind: String,
    pub target_id: String,
    pub before: Value,
    pub after: Value,
    pub state: String,
    pub parent_id: Option<Uuid>,
    /// The revision of the document this change created, when the change was a save and the revision was written.
    pub revision_id: Option<Uuid>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

/// The columns of an [`Entry`]; a macro because sqlx only takes SQL that is known at compile time.
macro_rules! columns {
    () => {
        "id, run_id, call_id, actor, tool, target_kind, target_id, before, after, state, parent_id, revision_id, created_at"
    };
}

/// How many times a journal write is tried, and the wait before each retry.
const WRITE_TRIES: [std::time::Duration; 2] = [
    std::time::Duration::from_millis(150),
    std::time::Duration::from_millis(600),
];

/// Writes down a change the assistant has made. The change is already in the site when this runs (the save and the journal
/// are two statements: the save goes through the app's own route), so a database hiccup would leave a change nobody can
/// undo; the write is retried, with the same row id so a retry after an unseen success cannot make a second row.
pub async fn record(
    pool: &PgPool,
    run: Uuid,
    tool: &str,
    target: (&str, &str),
    before: &Value,
    after: &Value,
) -> Result<Uuid, sqlx::Error> {
    let id = Uuid::now_v7();
    let mut waits = WRITE_TRIES.iter();
    loop {
        let written = sqlx::query(
            "insert into action_journal (id, run_id, tool, target_kind, target_id, before, after)
             values ($1, $2, $3, $4, $5, $6, $7) on conflict (id) do nothing",
        )
        .bind(id)
        .bind(run)
        .bind(tool)
        .bind(target.0)
        .bind(target.1)
        .bind(before)
        .bind(after)
        .execute(pool)
        .await;
        match (written, waits.next()) {
            (Ok(_), _) => return Ok(id),
            (Err(error), None) => return Err(error),
            (Err(error), Some(wait)) => {
                tracing::warn!(%error, tool, "an assistant change could not be journaled, trying again");
                tokio::time::sleep(*wait).await;
            }
        }
    }
}

/// The changes one run made, oldest first, with the undos and redos that followed.
pub async fn for_run(pool: &PgPool, run: Uuid) -> Result<Vec<Entry>, sqlx::Error> {
    sqlx::query_as(concat!(
        "select ",
        columns!(),
        " from action_journal where run_id = $1 order by created_at, id"
    ))
    .bind(run)
    .fetch_all(pool)
    .await
}

pub async fn get(pool: &PgPool, id: Uuid) -> Result<Option<Entry>, sqlx::Error> {
    sqlx::query_as(concat!(
        "select ",
        columns!(),
        " from action_journal where id = $1"
    ))
    .bind(id)
    .fetch_optional(pool)
    .await
}

/// Says which revision the journaled change `id` created. Best effort: the change stands without it, and a failure is logged.
pub async fn attach_revision(pool: &PgPool, id: Uuid, revision: Uuid) {
    if let Err(error) = sqlx::query("update action_journal set revision_id = $2 where id = $1")
        .bind(id)
        .bind(revision)
        .execute(pool)
        .await
    {
        tracing::warn!(%error, "the revision a journaled change created could not be recorded");
    }
}

/// What the assistant changed in one item lately: the changes that stand, newest first.
#[derive(Debug, Serialize)]
pub struct Edited {
    pub target_kind: String,
    pub target_id: String,
    /// How many changes stand.
    pub changes: usize,
    #[serde(with = "time::serde::rfc3339")]
    pub last_at: OffsetDateTime,
    /// The newest few, for the small diff on a card.
    pub entries: Vec<Entry>,
}

/// The most changes one item lists for its card; the rest are counted.
const EDITED_ENTRIES: usize = 3;

/// The assistant's changes of the last `days` days that still stand, grouped by item, newest item first. A change stands when it
/// is applied and an even number of undos lies between it and the original: an undo is a row that points at the one it undid, and
/// undoing that undo (a redo) points at it again.
pub async fn recently_edited(pool: &PgPool, days: i32) -> Result<Vec<Edited>, sqlx::Error> {
    let rows: Vec<Entry> = sqlx::query_as(concat!(
        "with recursive chain(id, depth) as (
             select id, 0 from action_journal where parent_id is null
             union all
             select j.id, c.depth + 1 from action_journal j join chain c on j.parent_id = c.id
         )
         select ",
        columns!(),
        " from action_journal
         where actor = 'assistant' and state = 'applied'
           and created_at > now() - make_interval(days => $1)
           and id in (select id from chain where depth % 2 = 0)
         order by created_at desc, id desc limit 500"
    ))
    .bind(days)
    .fetch_all(pool)
    .await?;
    Ok(group_by_item(rows))
}

/// One line of "what the assistant did": enough to name the change and say whether it still stands, without the bodies.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Line {
    pub tool: String,
    pub target_kind: String,
    pub target_id: String,
    /// `applied`, or `undone` once it was taken back.
    pub state: String,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

/// The most lines [`recent`] returns.
pub const RECENT_LIMIT: i64 = 100;

/// The assistant's own changes of the last `days` days, newest first. The rows that only undo another row are left out: they
/// show as the original turning `undone`.
pub async fn recent(pool: &PgPool, days: i32) -> Result<Vec<Line>, sqlx::Error> {
    sqlx::query_as(
        "select tool, target_kind, target_id, state, created_at from action_journal
         where actor = 'assistant' and parent_id is null and created_at > now() - make_interval(days => $1)
         order by created_at desc, id desc limit $2",
    )
    .bind(days)
    .bind(RECENT_LIMIT)
    .fetch_all(pool)
    .await
}

/// One run that changed something, for the history of changes: what was asked, how much it changed and when it last did.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ChangedRun {
    pub run: Uuid,
    /// The conversation it belongs to; `None` when it was not a conversation or that one was deleted.
    pub thread: Option<Uuid>,
    /// What the owner asked, when it was a conversation.
    pub question: Option<String>,
    /// The saved routine it ran for, when it did.
    pub routine: Option<String>,
    /// How many changes it made, taken back or not.
    pub changes: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub last_at: OffsetDateTime,
}

/// How many runs one page of the history holds.
pub const RUNS_PAGE: i64 = 20;

/// The runs that changed something, the latest change first. `before` continues a page: the `last_at` and run of its last line.
pub async fn changed_runs(
    pool: &PgPool,
    before: Option<(OffsetDateTime, Uuid)>,
) -> Result<Vec<ChangedRun>, sqlx::Error> {
    sqlx::query_as(
        "with changed as (
             select run_id, count(*) as changes, max(created_at) as last_at from action_journal
             where run_id is not null and parent_id is null and actor = 'assistant'
             group by run_id
             having $1::timestamptz is null or (max(created_at), run_id) < ($1, $2)
             order by last_at desc, run_id desc limit $3
         )
         select changed.run_id as run, thread.id as thread, case when thread.id is not null then turn.prompt end as question,
                (select workflow.name from agent_workflow_slots slot
                 join agent_workflows workflow on workflow.id = slot.workflow_id
                 where changed.run_id = any(slot.run_ids) limit 1) as routine,
                changed.changes, changed.last_at
         from changed
         left join agent_thread_turns turn on turn.run_id = changed.run_id
         left join agent_threads thread on thread.id = turn.thread_id and thread.deleted_at is null
         order by changed.last_at desc, changed.run_id desc",
    )
    .bind(before.map(|(at, _)| at))
    .bind(before.map(|(_, run)| run))
    .bind(RUNS_PAGE)
    .fetch_all(pool)
    .await
}

/// Groups newest-first entries by item, keeping the first appearance order and the newest few of each.
pub fn group_by_item(rows: Vec<Entry>) -> Vec<Edited> {
    let mut groups: Vec<Edited> = Vec::new();
    for entry in rows {
        let at = groups.iter().position(|group| {
            group.target_kind == entry.target_kind && group.target_id == entry.target_id
        });
        match at {
            Some(index) => {
                let group = &mut groups[index];
                group.changes += 1;
                if group.entries.len() < EDITED_ENTRIES {
                    group.entries.push(entry);
                }
            }
            None => groups.push(Edited {
                target_kind: entry.target_kind.clone(),
                target_id: entry.target_id.clone(),
                changes: 1,
                last_at: entry.created_at,
                entries: vec![entry],
            }),
        }
    }
    groups
}

/// Records that `entry` was taken back (`target` is the new address of the thing when putting it back gave it one): it becomes `undone` and its inverse is added as an applied row. Returns the
/// inverse, or `None` when another undo got there first (the change was already taken back, which is what was wanted).
pub async fn mark_undone(
    pool: &PgPool,
    entry: &Entry,
    target: Option<&str>,
    key: Option<&str>,
) -> Result<Option<Entry>, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let inverse = take_back_in(&mut tx, entry, target, key).await?;
    tx.commit().await?;
    Ok(inverse)
}

/// `mark_undone` inside the caller's transaction.
async fn take_back_in(
    tx: &mut sqlx::PgConnection,
    entry: &Entry,
    target: Option<&str>,
    key: Option<&str>,
) -> Result<Option<Entry>, sqlx::Error> {
    let claimed = sqlx::query(
        "update action_journal set state = 'undone' where id = $1 and state = 'applied'",
    )
    .bind(entry.id)
    .execute(&mut *tx)
    .await?
    .rows_affected();
    if claimed == 0 {
        return Ok(None);
    }
    let inverse: Entry = sqlx::query_as(concat!(
        "insert into action_journal (id, run_id, actor, tool, target_kind, target_id, before, after, parent_id, undo_key)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         returning ",
        columns!()
    ))
    .bind(Uuid::now_v7())
    .bind(entry.run_id)
    .bind(&entry.actor)
    .bind(&entry.tool)
    .bind(&entry.target_kind)
    .bind(target.unwrap_or(&entry.target_id))
    .bind(&entry.after)
    .bind(&entry.before)
    .bind(entry.id)
    .bind(key)
    .fetch_one(&mut *tx)
    .await?;
    Ok(Some(inverse))
}

/// Writes what a document save says about itself, in the save's own transaction (`ContentRepository::upsert_noted`).
/// A change already taken back by someone else fails the save, so the words are never put back twice.
pub async fn note_in(
    tx: &mut sqlx::PgConnection,
    note: &crate::app::ports::ChangeNote,
) -> Result<(), crate::error::AppError> {
    use crate::app::ports::ChangeNote;
    match note {
        ChangeNote::Made(made) => {
            sqlx::query(
                "insert into action_journal (id, run_id, call_id, tool, target_kind, target_id, before, after)
                 values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (id) do nothing",
            )
            .bind(made.id)
            .bind(made.run)
            .bind(&made.call)
            .bind(&made.tool)
            .bind(&made.target_kind)
            .bind(&made.target_id)
            .bind(&made.before)
            .bind(&made.after)
            .execute(&mut *tx)
            .await?;
        }
        ChangeNote::TakenBack { entry, key, target } => {
            let found: Option<Entry> = sqlx::query_as(concat!(
                "select ",
                columns!(),
                " from action_journal where id = $1 for update"
            ))
            .bind(entry)
            .fetch_optional(&mut *tx)
            .await?;
            let Some(found) = found else {
                return Err(crate::error::AppError::Validation(
                    "that change is no longer in the journal".to_owned(),
                ));
            };
            if take_back_in(tx, &found, target.as_deref(), key.as_deref())
                .await?
                .is_none()
            {
                return Err(crate::error::AppError::Validation(
                    "that change was already taken back".to_owned(),
                ));
            }
        }
    }
    Ok(())
}

/// Commits `tx`, with the assistant's journal row written in it first when the request carried one. A repository whose
/// write has no `ContentRepository::upsert_noted` of its own ends its transaction here, so the change and its row stand
/// together or not at all.
pub async fn commit_noted(
    mut tx: sqlx::Transaction<'_, sqlx::Postgres>,
    note: Option<&crate::app::ports::ChangeNote>,
) -> Result<(), crate::error::AppError> {
    if let Some(note) = note {
        note_in(&mut tx, note).await?;
    }
    tx.commit().await?;
    Ok(())
}

/// Writes a [`ChangeNote`](crate::app::ports::ChangeNote) into the journal with the change that a store makes.
pub struct JournalRecords;

impl agent_store_postgres::RecordWriter for JournalRecords {
    fn write<'a>(
        &'a self,
        change: &'a mut sqlx::PgConnection,
        record: serde_json::Value,
    ) -> agent_ports::BoxFuture<'a, Result<Option<String>, StoreFailed>> {
        Box::pin(async move {
            let note = serde_json::from_value(record).map_err(|e| StoreFailed(e.to_string()))?;
            match note_in(change, &note).await {
                Ok(()) => Ok(None),
                Err(crate::error::AppError::Validation(why)) => Ok(Some(why)),
                Err(error) => Err(StoreFailed(error.to_string())),
            }
        })
    }
}

/// The newest row that takes `entry` back (or puts it back), when there is one.
pub async fn inverse_of(pool: &PgPool, entry: Uuid) -> Result<Option<Entry>, sqlx::Error> {
    sqlx::query_as(concat!(
        "select ",
        columns!(),
        " from action_journal where parent_id = $1 order by created_at desc, id desc limit 1"
    ))
    .bind(entry)
    .fetch_optional(pool)
    .await
}

/// The row an Undo or Redo with this idempotency key produced, when there was one.
pub async fn by_undo_key(pool: &PgPool, key: &str) -> Result<Option<Entry>, sqlx::Error> {
    sqlx::query_as(concat!(
        "select ",
        columns!(),
        " from action_journal where undo_key = $1"
    ))
    .bind(key)
    .fetch_optional(pool)
    .await
}

/// Whether the journal has already shrunk this row to its summary line, which happens once it is older than the keep time.
pub fn is_compacted(entry: &Entry) -> bool {
    entry.before.as_object().is_some_and(|side| side.is_empty())
        && entry.after.as_object().is_some_and(|side| side.is_empty())
}

/// Whether `entry` is older than `keep_days`, and so can no longer be taken back.
pub fn is_expired(entry: &Entry, keep_days: u32) -> bool {
    entry.created_at < time::OffsetDateTime::now_utc() - time::Duration::days(i64::from(keep_days))
}

/// Shrinks every row older than `keep_days` to its summary line (which tool, which target, when): what it held before
/// and after goes, so the table does not keep old text for ever. The documents' own revision history is not touched.
/// Returns how many rows were shrunk.
pub async fn compact(pool: &PgPool, keep_days: u32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "update action_journal set before = '{}'::jsonb, after = '{}'::jsonb
         where created_at < now() - make_interval(days => $1) and not (before = '{}'::jsonb and after = '{}'::jsonb)",
    )
    .bind(i32::try_from(keep_days).unwrap_or(i32::MAX))
    .execute(pool)
    .await?
    .rows_affected())
}

/// The tools whose changes count toward the owner's daily limit (Settings → AI): every preference-tier (T2) tool. A trailing
/// `%` matches any ending, as in SQL `like`.
pub const DAILY_LIMITED: &[&str] = &[
    "settings.%",
    "grammar.%",
    "library.%",
    "calendar.%",
    "notifications.%",
    "reviews.resolve_comment",
];

/// Whether a change by `tool` counts toward the daily limit.
pub fn counts_toward_daily_limit(tool: &str) -> bool {
    DAILY_LIMITED
        .iter()
        .any(|pattern| match pattern.strip_suffix('%') {
            Some(prefix) => tool.starts_with(prefix),
            None => tool == *pattern,
        })
}

/// How many preference changes the assistant has made since `since` (an undo is not a new change).
pub async fn preference_changes_since(
    pool: &PgPool,
    since: time::OffsetDateTime,
) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar(
        "select count(*) from action_journal
         where parent_id is null and created_at >= $1 and tool like any($2)",
    )
    .bind(since)
    .bind(DAILY_LIMITED)
    .fetch_one(pool)
    .await
}
