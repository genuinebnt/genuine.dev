use agent_core::RunId;
use agent_ports::BoxFuture;
use agent_ports::stores::{
    About, Clearing, Conversation, ConversationChange, ConversationFilter, ConversationId,
    ConversationStore, DueClearing, FoundTurn, Listed, NewTurn, RepliesTo, Shelf, StoreFailed,
    Subject, Summary, Turn, TurnEnd, TurnMark, TurnSearch, TurnState, Wanted,
};
use pgvector::Vector;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use crate::sql::{anywhere, count, failed, ids, read};

/// Conversations in the tables `agent_threads` and `agent_thread_turns`, and what belongs to them.
#[derive(Debug, Clone)]
pub struct PgConversations {
    pool: PgPool,
}

impl PgConversations {
    /// A store using `pool`. The tables must already exist.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

/// The turn the summary of the conversation `h` ends at. It is kept as the time that turn was asked.
macro_rules! summary_end {
    () => {
        "(select s.run_id from agent_thread_turns s \
          where s.created_at = h.summary_through and s.run_id in (select w.run_id from agent_turns_of(h.id) w) limit 1)"
    };
}

/// The columns of a [`ConversationRow`], of the conversation `h`.
macro_rules! conversation_columns {
    () => {
        concat!(
            "h.id, h.title, h.about_scope, h.about_ref, h.pinned, h.archived_at is not null as archived, \
             h.deleted_at is not null as deleted, h.paused_at is not null as paused, h.left_out, h.summary, h.tip_run, \
             (extract(epoch from h.updated_at) * 1000)::bigint as updated_at_ms, ",
            summary_end!(),
            " as summary_run"
        )
    };
}

/// The columns of a [`TurnRow`], of the turn `t`.
macro_rules! turn_columns {
    () => {
        "t.run_id, t.thread_id, t.after_run, t.prompt, t.reply_to, t.reply_quote, t.given, t.status, t.answer, t.findings, t.outside_text, t.covers, \
         case when t.flagged_at is not null then t.flag_note end as flag, \
         (extract(epoch from t.created_at) * 1000)::bigint as asked_at_ms"
    };
}

#[derive(sqlx::FromRow)]
struct ConversationRow {
    id: Uuid,
    title: String,
    about_scope: Option<String>,
    about_ref: Option<String>,
    pinned: bool,
    archived: bool,
    deleted: bool,
    paused: bool,
    left_out: Vec<String>,
    summary: Option<String>,
    summary_run: Option<Uuid>,
    tip_run: Option<Uuid>,
    updated_at_ms: i64,
}

impl TryFrom<ConversationRow> for Conversation {
    type Error = StoreFailed;

    fn try_from(row: ConversationRow) -> Result<Self, StoreFailed> {
        Ok(Self {
            id: ConversationId(row.id),
            title: row.title,
            subject: row
                .about_scope
                .zip(row.about_ref)
                .map(|(kind, reference)| Subject { kind, reference }),
            pinned: row.pinned,
            archived: row.archived,
            deleted: row.deleted,
            paused: row.paused,
            left_out: row.left_out,
            summary: row.summary.zip(row.summary_run).map(|(text, run)| Summary {
                text,
                through: RunId(run),
            }),
            last: row.tip_run.map(RunId),
            updated_at_ms: u64::try_from(row.updated_at_ms).map_err(failed)?,
        })
    }
}

#[derive(sqlx::FromRow)]
struct ListedRow {
    #[sqlx(flatten)]
    conversation: ConversationRow,
    turns: i64,
    newest: Option<String>,
    preview: String,
    hit: Option<String>,
    hit_run: Option<Uuid>,
}

impl TryFrom<ListedRow> for Listed {
    type Error = StoreFailed;

    fn try_from(row: ListedRow) -> Result<Self, StoreFailed> {
        Ok(Self {
            conversation: row.conversation.try_into()?,
            turns: u32::try_from(row.turns).map_err(failed)?,
            newest: row.newest.as_deref().map(state).transpose()?,
            preview: row.preview,
            hit: row.hit,
            hit_run: row.hit_run.map(RunId),
        })
    }
}

#[derive(sqlx::FromRow)]
struct TurnRow {
    run_id: Uuid,
    thread_id: Uuid,
    after_run: Option<Uuid>,
    prompt: String,
    reply_to: Option<Uuid>,
    reply_quote: Option<String>,
    given: Value,
    status: String,
    answer: Option<String>,
    findings: Value,
    outside_text: bool,
    covers: Vec<String>,
    flag: Option<String>,
    asked_at_ms: i64,
}

impl TryFrom<TurnRow> for Turn {
    type Error = StoreFailed;

    fn try_from(row: TurnRow) -> Result<Self, StoreFailed> {
        Ok(Self {
            conversation: ConversationId(row.thread_id),
            asked: NewTurn {
                run: RunId(row.run_id),
                after: row.after_run.map(RunId),
                question: row.prompt,
                replies_to: row.reply_to.map(|run| RepliesTo {
                    run: RunId(run),
                    words: row.reply_quote,
                }),
                given: row.given,
            },
            state: state(&row.status)?,
            answer: row.answer,
            findings: row.findings,
            outside_text: row.outside_text,
            offered: row.covers,
            flag: row.flag,
            asked_at_ms: u64::try_from(row.asked_at_ms).map_err(failed)?,
        })
    }
}

/// What each mark is known by, as the list's query reads it.
fn marks(marks: &[TurnMark]) -> Value {
    marks
        .iter()
        .map(|mark| json!({ "runs": ids(&mark.runs), "answer": mark.answer }))
        .collect()
}

fn subjects(about: &About) -> Value {
    about
        .subjects
        .iter()
        .map(|subject| json!({ "kind": subject.kind, "reference": subject.reference }))
        .collect()
}

fn since_1970(ms: Option<u64>) -> Result<Option<i64>, StoreFailed> {
    ms.map(i64::try_from).transpose().map_err(failed)
}

fn state(text: &str) -> Result<TurnState, StoreFailed> {
    TurnState::parse(text).ok_or_else(|| failed(format!("unknown state {text:?}")))
}

/// The most words of a question that are looked for.
const MOST_WORDS: usize = 32;

/// A `to_tsquery` text for turns with any of the words; none when they are to be taken exactly, or there are none.
fn any_word(wanted: Wanted<'_>) -> Option<String> {
    let words: Vec<String> = wanted
        .words
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .take(MOST_WORDS)
        .map(str::to_lowercase)
        .collect();
    (!wanted.exact && !words.is_empty()).then(|| words.join(" | "))
}

impl ConversationStore for PgConversations {
    fn open<'a>(&'a self, title: &'a str) -> BoxFuture<'a, Result<ConversationId, StoreFailed>> {
        Box::pin(async move {
            let id = Uuid::now_v7();
            sqlx::query("insert into agent_threads (id, title) values ($1, $2)")
                .bind(id)
                .bind(title)
                .execute(&self.pool)
                .await
                .map_err(failed)?;
            Ok(ConversationId(id))
        })
    }

    fn copy<'a>(
        &'a self,
        original: ConversationId,
        last: RunId,
        title: &'a str,
    ) -> BoxFuture<'a, Result<Option<ConversationId>, StoreFailed>> {
        Box::pin(async move {
            let made: Option<Uuid> = sqlx::query_scalar(
                "insert into agent_threads (id, title, about_scope, about_ref, left_out, summary, summary_through, tip_run) \
                 select $2, $3, about_scope, about_ref, left_out, summary, summary_through, $4 from agent_threads \
                 where id = $1 and deleted_at is null and $4 in (select w.run_id from agent_turns_of($1) w) \
                 returning id",
            )
            .bind(original.0)
            .bind(Uuid::now_v7())
            .bind(title)
            .bind(last.0)
            .fetch_optional(&self.pool)
            .await
            .map_err(failed)?;
            Ok(made.map(ConversationId))
        })
    }

    fn get(&self, id: ConversationId) -> BoxFuture<'_, Result<Option<Conversation>, StoreFailed>> {
        Box::pin(async move {
            let row: Option<ConversationRow> = sqlx::query_as(concat!(
                "select ",
                conversation_columns!(),
                " from agent_threads h where h.id = $1"
            ))
            .bind(id.0)
            .fetch_optional(&self.pool)
            .await
            .map_err(failed)?;
            row.map(Conversation::try_from).transpose()
        })
    }

    fn list<'a>(
        &'a self,
        filter: &'a ConversationFilter,
    ) -> BoxFuture<'a, Result<Vec<Listed>, StoreFailed>> {
        Box::pin(async move {
            let shelf = match filter.shelf {
                Shelf::Current => "current",
                Shelf::Archived => "archived",
                Shelf::Deleted => "deleted",
            };
            let only: Option<Vec<Uuid>> = filter
                .only
                .as_ref()
                .map(|only| only.iter().map(|id| id.0).collect());
            let looked_for = filter.text.is_some() || !filter.turn.is_empty();
            // The preview starts with the turn and the hit 50 characters before the words; both are 200 characters on one line.
            let rows: Vec<ListedRow> = sqlx::query_as(concat!(
                "select ",
                conversation_columns!(),
                ", (select count(*) from agent_turns_of(h.id)) as turns, \
                 (select u.status from agent_thread_turns u where u.thread_id = h.id \
                  order by u.created_at desc, u.run_id desc limit 1) as newest, \
                 coalesce((select left(regexp_replace(coalesce(nullif(u.answer, ''), u.prompt), '\\s+', ' ', 'g'), 200) \
                           from agent_thread_turns u where u.thread_id = h.id or u.run_id = h.tip_run \
                           order by u.created_at desc, u.run_id desc limit 1), '') as preview, \
                 m.hit, m.run_id as hit_run \
                 from agent_threads h left join lateral ( \
                     select u.run_id, coalesce( \
                         (select regexp_replace(substring(v.txt from greatest(position(lower($3::text) in lower(v.txt)) - 50, 1) for 200), \
                                                '\\s+', ' ', 'g') \
                          from (values (1, u.answer), (2, u.prompt)) v(place, txt) \
                          where position(lower($3::text) in lower(v.txt)) > 0 order by v.place limit 1), \
                         left(regexp_replace(coalesce(nullif(u.answer, ''), u.prompt), '\\s+', ' ', 'g'), 200)) as hit \
                     from agent_thread_turns u \
                     where $6 and u.thread_id = h.id \
                       and ($2::text is null or u.prompt ilike $2 or u.answer ilike $2 or ($7 and h.title ilike $2)) \
                       and (not $8 or u.flagged_at is not null) \
                       and ($9::bigint is null or (extract(epoch from u.created_at) * 1000)::bigint >= $9) \
                       and ($10::bigint is null or (extract(epoch from u.created_at) * 1000)::bigint < $10) \
                       and not exists ( \
                           select 1 from jsonb_array_elements($11::jsonb) k \
                           where not coalesce(k -> 'runs' ? u.run_id::text or u.answer ~ (k ->> 'answer'), false)) \
                     order by u.run_id in (select w.run_id from agent_turns_to(h.tip_run) w) desc, u.created_at desc, u.run_id desc \
                     limit 1) m on true \
                 where case $1::text \
                         when 'deleted' then h.deleted_at is not null \
                         when 'archived' then h.archived_at is not null and h.deleted_at is null \
                         else h.archived_at is null and h.deleted_at is null end \
                   and (not $6 or m.run_id is not null or (not $7 and h.title ilike $2)) \
                   and ($4::uuid[] is null or h.id = any($4)) \
                   and ($12::jsonb is null \
                        or exists (select 1 from jsonb_array_elements($12) s \
                                   where s ->> 'kind' = h.about_scope and s ->> 'reference' = h.about_ref) \
                        or exists (select 1 from agent_thread_turns u where u.thread_id = h.id and u.run_id = any($13))) \
                 order by h.pinned desc, h.updated_at desc limit $5"
            ))
            .bind(shelf)
            .bind(filter.text.as_deref().map(anywhere))
            .bind(&filter.text)
            .bind(only)
            .bind(filter.limit.map(i64::from))
            .bind(looked_for)
            .bind(!filter.turn.is_empty())
            .bind(filter.turn.marked_wrong)
            .bind(since_1970(filter.turn.asked_from_ms)?)
            .bind(since_1970(filter.turn.asked_before_ms)?)
            .bind(marks(&filter.turn.marks))
            .bind(filter.about.as_ref().map(subjects))
            .bind(filter.about.as_ref().map(|about| ids(&about.runs)))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            read(rows)
        })
    }

    fn change(
        &self,
        id: ConversationId,
        change: ConversationChange,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(
                "update agent_threads set \
                    title = coalesce($2, title), \
                    pinned = coalesce($3, pinned), \
                    archived_at = case when $4::boolean is null then archived_at when $4 then coalesce(archived_at, now()) end, \
                    deleted_at = case when $5::boolean is null then deleted_at when $5 then coalesce(deleted_at, now()) end, \
                    paused_at = case when $6::boolean is null then paused_at when $6 then coalesce(paused_at, now()) end, \
                    left_out = coalesce($7, left_out), \
                    tip_run = coalesce($8, tip_run) \
                 where id = $1 and ($8::uuid is null or $8 in (select w.run_id from agent_turns_of($1) w))",
            )
            .bind(id.0)
            .bind(change.title)
            .bind(change.pinned)
            .bind(change.archived)
            .bind(change.deleted)
            .bind(change.paused)
            .bind(change.left_out)
            .bind(change.last.map(|run| run.0))
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected() == 1)
        })
    }

    fn set_subject(
        &self,
        id: ConversationId,
        subject: Subject,
    ) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query(
                "update agent_threads set about_scope = $2, about_ref = $3 where id = $1 and about_ref is null",
            )
            .bind(id.0)
            .bind(subject.kind)
            .bind(subject.reference)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn remove_empty(&self, id: ConversationId) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query(
                "delete from agent_threads h where h.id = $1 and h.tip_run is null \
                 and not exists (select 1 from agent_thread_turns where thread_id = h.id) \
                 and not exists (select 1 from agent_waiting_messages where thread_id = h.id)",
            )
            .bind(id.0)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn remove_deleted(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let before = i64::try_from(before_ms).map_err(failed)?;
            let mut tx = self.pool.begin().await.map_err(failed)?;
            sqlx::query(
                "with gone as materialized ( \
                     select id from agent_threads where deleted_at < to_timestamp($1 / 1000.0)), \
                 heirs as ( \
                     select distinct on (t.run_id) t.run_id, h.id \
                     from agent_threads h \
                     cross join lateral agent_turns_to(h.tip_run) w \
                     join agent_thread_turns t on t.run_id = w.run_id \
                     where exists (select 1 from gone) and h.id not in (select id from gone) \
                       and t.thread_id in (select id from gone) \
                     order by t.run_id, h.created_at) \
                 update agent_thread_turns t set thread_id = heirs.id from heirs where t.run_id = heirs.run_id",
            )
            .bind(before)
            .execute(&mut *tx)
            .await
            .map_err(failed)?;
            let gone = sqlx::query(
                "delete from agent_threads where deleted_at < to_timestamp($1 / 1000.0)",
            )
            .bind(before)
            .execute(&mut *tx)
            .await
            .map_err(failed)?;
            tx.commit().await.map_err(failed)?;
            Ok(gone.rows_affected())
        })
    }

    fn begin(&self, id: ConversationId, turn: NewTurn) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let mut tx = self.pool.begin().await.map_err(failed)?;
            let (reply_to, reply_quote) = turn
                .replies_to
                .map(|reply| (reply.run.0, reply.words))
                .unzip();
            sqlx::query(
                "insert into agent_thread_turns (run_id, thread_id, after_run, prompt, given, reply_to, reply_quote) \
                 values ($1, $2, $3, $4, $5, $6, $7)",
            )
            .bind(turn.run.0)
            .bind(id.0)
            .bind(turn.after.map(|run| run.0))
            .bind(turn.question)
            .bind(turn.given)
            .bind(reply_to)
            .bind(reply_quote.flatten())
            .execute(&mut *tx)
            .await
            .map_err(failed)?;
            sqlx::query("update agent_threads set updated_at = now(), tip_run = $2 where id = $1")
                .bind(id.0)
                .bind(turn.run.0)
                .execute(&mut *tx)
                .await
                .map_err(failed)?;
            tx.commit().await.map_err(failed)
        })
    }

    fn end(&self, run: RunId, end: TurnEnd) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query(
                "with ended as ( \
                     update agent_thread_turns \
                     set answer = $2, status = $3, findings = $4, outside_text = $5, covers = $6 \
                     where run_id = $1 returning thread_id) \
                 update agent_threads set updated_at = now() where id in (select thread_id from ended)",
            )
            .bind(run.0)
            .bind(end.answer)
            .bind(end.state.as_str())
            .bind(end.findings)
            .bind(end.outside_text)
            .bind(end.offered)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn withdraw(
        &self,
        run: RunId,
        back_to: Option<RunId>,
    ) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let mut tx = self.pool.begin().await.map_err(failed)?;
            sqlx::query(
                "update agent_threads set tip_run = $2 where tip_run = $1 \
                 and exists (select 1 from agent_thread_turns where run_id = $1 and status = 'running')",
            )
            .bind(run.0)
            .bind(back_to.map(|run| run.0))
            .execute(&mut *tx)
            .await
            .map_err(failed)?;
            sqlx::query("delete from agent_thread_turns where run_id = $1 and status = 'running'")
                .bind(run.0)
                .execute(&mut *tx)
                .await
                .map_err(failed)?;
            tx.commit().await.map_err(failed)
        })
    }

    fn stop_running<'a>(&'a self, keep: &'a [RunId]) -> BoxFuture<'a, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(
                "update agent_thread_turns set status = 'stopped', outside_text = true \
                 where status = 'running' and not (run_id = any($1))",
            )
            .bind(ids(keep))
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected())
        })
    }

    fn by_run<'a>(&'a self, runs: &'a [RunId]) -> BoxFuture<'a, Result<Vec<Turn>, StoreFailed>> {
        Box::pin(async move {
            let rows: Vec<TurnRow> = sqlx::query_as(concat!(
                "select ",
                turn_columns!(),
                " from agent_thread_turns t where t.run_id = any($1)"
            ))
            .bind(ids(runs))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            read(rows)
        })
    }

    fn finished_after(
        &self,
        after_ms: u64,
        most: usize,
    ) -> BoxFuture<'_, Result<Vec<Turn>, StoreFailed>> {
        Box::pin(async move {
            // Compared as a reader sees them, in whole milliseconds, or the last turn read would be found again.
            let rows: Vec<TurnRow> = sqlx::query_as(concat!(
                "select ",
                turn_columns!(),
                " from agent_thread_turns t \
                 where t.status = 'finished' and date_trunc('milliseconds', t.created_at) > to_timestamp($1 / 1000.0) \
                 order by t.created_at desc, t.run_id desc limit $2"
            ))
            .bind(i64::try_from(after_ms).map_err(failed)?)
            .bind(count(most))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            let mut turns: Vec<Turn> = read(rows)?;
            turns.reverse();
            Ok(turns)
        })
    }

    fn turns(&self, id: ConversationId) -> BoxFuture<'_, Result<Vec<Turn>, StoreFailed>> {
        Box::pin(async move {
            let rows: Vec<TurnRow> = sqlx::query_as(concat!(
                "select ",
                turn_columns!(),
                " from agent_thread_turns t where t.run_id in (select w.run_id from agent_turns_of($1) w) \
                 order by t.created_at, t.run_id"
            ))
            .bind(id.0)
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            read(rows)
        })
    }

    fn flag<'a>(
        &'a self,
        run: RunId,
        note: Option<&'a str>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(
                "update agent_thread_turns \
                 set flagged_at = case when $2::text is not null then coalesce(flagged_at, now()) end, \
                     flag_note = coalesce($2, '') \
                 where run_id = $1",
            )
            .bind(run.0)
            .bind(note)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected() == 1)
        })
    }

    fn summarize(
        &self,
        id: ConversationId,
        over: Option<RunId>,
        summary: Summary,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(concat!(
                "update agent_threads h set summary = $2, summary_through = t.created_at \
                 from agent_thread_turns t \
                 where h.id = $1 and t.run_id = $3 and ",
                summary_end!(),
                " is not distinct from $4"
            ))
            .bind(id.0)
            .bind(summary.text)
            .bind(summary.through.0)
            .bind(over.map(|run| run.0))
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected() == 1)
        })
    }

    fn clear(
        &self,
        id: ConversationId,
        clearing: Clearing,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let mut tx = self.pool.begin().await.map_err(failed)?;
            let kept = sqlx::query(
                "insert into agent_thread_clears (id, thread_id, summary, summary_through, runs, memories) \
                 select $2, h.id, case when $3 then h.summary end, case when $3 then h.summary_through end, \
                        case when $4 then array(select run_id from agent_thread_turns where thread_id = h.id) \
                             else '{}'::uuid[] end, $5 \
                 from agent_threads h where h.id = $1 and h.deleted_at is null for update",
            )
            .bind(id.0)
            .bind(Uuid::now_v7())
            .bind(clearing.summary)
            .bind(clearing.logs)
            .bind(clearing.elsewhere)
            .execute(&mut *tx)
            .await
            .map_err(failed)?;
            if kept.rows_affected() == 0 {
                return Ok(false);
            }
            sqlx::query(
                "update agent_threads \
                 set summary = case when not $2 then summary end, \
                     summary_through = case when not $2 then summary_through end, \
                     deleted_at = case when $3 then now() end \
                 where id = $1",
            )
            .bind(id.0)
            .bind(clearing.summary)
            .bind(clearing.conversation)
            .execute(&mut *tx)
            .await
            .map_err(failed)?;
            tx.commit().await.map_err(failed)?;
            Ok(true)
        })
    }

    fn set_aside_elsewhere(
        &self,
        id: ConversationId,
    ) -> BoxFuture<'_, Result<Vec<Uuid>, StoreFailed>> {
        Box::pin(async move {
            sqlx::query_scalar(
                "select unnest(memories) from agent_thread_clears where thread_id = $1",
            )
            .bind(id.0)
            .fetch_all(&self.pool)
            .await
            .map_err(failed)
        })
    }

    fn undo_clearings(&self, id: ConversationId) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let mut tx = self.pool.begin().await.map_err(failed)?;
            sqlx::query(
                "update agent_threads h set summary = c.summary, summary_through = c.summary_through \
                 from agent_thread_clears c \
                 where h.id = $1 and c.thread_id = h.id and c.summary is not null and h.summary is null",
            )
            .bind(id.0)
            .execute(&mut *tx)
            .await
            .map_err(failed)?;
            sqlx::query("delete from agent_thread_clears where thread_id = $1")
                .bind(id.0)
                .execute(&mut *tx)
                .await
                .map_err(failed)?;
            tx.commit().await.map_err(failed)
        })
    }

    fn due_clearings(
        &self,
        before_ms: u64,
    ) -> BoxFuture<'_, Result<Vec<DueClearing>, StoreFailed>> {
        Box::pin(async move {
            let rows: Vec<(Uuid, Vec<Uuid>)> = sqlx::query_as(
                "select id, runs from agent_thread_clears where cleared_at < to_timestamp($1 / 1000.0) order by cleared_at",
            )
            .bind(i64::try_from(before_ms).map_err(failed)?)
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            Ok(rows
                .into_iter()
                .map(|(id, runs)| DueClearing {
                    id,
                    runs: runs.into_iter().map(RunId).collect(),
                })
                .collect())
        })
    }

    fn forget_clearings<'a>(&'a self, ids: &'a [Uuid]) -> BoxFuture<'a, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query("delete from agent_thread_clears where id = any($1)")
                .bind(ids)
                .execute(&self.pool)
                .await
                .map_err(failed)?;
            Ok(())
        })
    }
}

#[derive(sqlx::FromRow)]
struct FoundRow {
    thread_id: Uuid,
    title: String,
    run_id: Uuid,
    question: String,
    answer: String,
    outside_text: bool,
    asked_at_ms: i64,
}

impl TryFrom<FoundRow> for FoundTurn {
    type Error = StoreFailed;

    fn try_from(row: FoundRow) -> Result<Self, StoreFailed> {
        Ok(Self {
            conversation: ConversationId(row.thread_id),
            title: row.title,
            run: RunId(row.run_id),
            question: row.question,
            answer: row.answer,
            outside_text: row.outside_text,
            asked_at_ms: u64::try_from(row.asked_at_ms).map_err(failed)?,
        })
    }
}

impl TurnSearch for PgConversations {
    fn by_words<'a>(
        &'a self,
        wanted: Wanted<'a>,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<RunId>, StoreFailed>> {
        Box::pin(async move {
            let found: Vec<Uuid> = sqlx::query_scalar(
                "select t.run_id \
                 from agent_thread_turns t join agent_threads h on h.id = t.thread_id, \
                      (select websearch_to_tsquery('english', $1) as typed) typed, \
                      lateral (select coalesce(to_tsquery('english', $2), typed.typed) as wanted) q \
                 where t.status = 'finished' and h.deleted_at is null and t.search_tsv @@ q.wanted \
                 order by (t.search_tsv @@ typed.typed) desc, ts_rank_cd(t.search_tsv, q.wanted, 1) desc, t.created_at desc \
                 limit $3",
            )
            .bind(wanted.words)
            .bind(any_word(wanted))
            .bind(count(most))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            Ok(found.into_iter().map(RunId).collect())
        })
    }

    fn by_meaning<'a>(
        &'a self,
        meaning: Vec<f32>,
        model: &'a str,
        least: f64,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<RunId>, StoreFailed>> {
        Box::pin(async move {
            let found: Vec<Uuid> = sqlx::query_scalar(
                "select v.run_id \
                 from agent_turn_vectors v \
                 join agent_thread_turns t on t.run_id = v.run_id \
                 join agent_threads h on h.id = t.thread_id \
                 where v.model = $1 and t.status = 'finished' and h.deleted_at is null \
                   and 1 - (v.embedding <=> $2) >= $3 \
                 order by v.embedding <=> $2 limit $4",
            )
            .bind(model)
            .bind(Vector::from(meaning))
            .bind(least)
            .bind(count(most))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            Ok(found.into_iter().map(RunId).collect())
        })
    }

    fn found<'a>(
        &'a self,
        runs: &'a [RunId],
        wanted: Wanted<'a>,
    ) -> BoxFuture<'a, Result<Vec<FoundTurn>, StoreFailed>> {
        const QUESTION: &str = "StartSel=[, StopSel=], MaxWords=30, MinWords=10";
        const ANSWER: &str = "StartSel=[, StopSel=], MaxFragments=2, MaxWords=30, MinWords=10";
        Box::pin(async move {
            let rows: Vec<FoundRow> = sqlx::query_as(
                "select t.thread_id, h.title, t.run_id, \
                        ts_headline('english', t.prompt, q.wanted, $4) as question, \
                        ts_headline('english', coalesce(t.answer, ''), q.wanted, $5) as answer, \
                        t.outside_text, (extract(epoch from t.created_at) * 1000)::bigint as asked_at_ms \
                 from unnest($1::uuid[]) with ordinality as chosen(run, place) \
                 join agent_thread_turns t on t.run_id = chosen.run \
                 join agent_threads h on h.id = t.thread_id, \
                 (select coalesce(to_tsquery('english', $3), websearch_to_tsquery('english', $2)) as wanted) q \
                 order by chosen.place",
            )
            .bind(ids(runs))
            .bind(wanted.words)
            .bind(any_word(wanted))
            .bind(QUESTION)
            .bind(ANSWER)
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            read(rows)
        })
    }

    fn without_meaning<'a>(
        &'a self,
        model: &'a str,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<Turn>, StoreFailed>> {
        Box::pin(async move {
            let rows: Vec<TurnRow> = sqlx::query_as(concat!(
                "select ",
                turn_columns!(),
                " from agent_thread_turns t \
                 join agent_threads h on h.id = t.thread_id \
                 left join agent_turn_vectors v on v.run_id = t.run_id and v.model = $1 \
                 where t.status = 'finished' and h.deleted_at is null and v.run_id is null \
                 order by t.created_at desc limit $2"
            ))
            .bind(model)
            .bind(count(most))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            read(rows)
        })
    }

    fn keep_meaning<'a>(
        &'a self,
        run: RunId,
        model: &'a str,
        meaning: Vec<f32>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>> {
        Box::pin(async move {
            // A conversation removed while its turn was being turned into a vector keeps nothing behind.
            let done = sqlx::query(
                "insert into agent_turn_vectors (run_id, model, embedding) \
                 select run_id, $2, $3 from agent_thread_turns where run_id = $1 \
                 on conflict (run_id) do update \
                    set model = excluded.model, embedding = excluded.embedding, made_at = now()",
            )
            .bind(run.0)
            .bind(model)
            .bind(Vector::from(meaning))
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected() == 1)
        })
    }
}
