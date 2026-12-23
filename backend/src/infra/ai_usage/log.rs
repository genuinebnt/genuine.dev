//! The log of Analytics → AI (docs/redesign/AiUsage.html): one line for each thing that happened, not for each request. The
//! steps of a run are one line, an answer and its corrections are one line, and so is a draft saved many times in an evening.
//! It says what ran and on which post, never what was asked or answered.

use serde::{Deserialize, Serialize};
use sqlx::types::Json;
use sqlx::{FromRow, PgPool};
use time::{Date, OffsetDateTime};
use uuid::Uuid;

use super::report::{Range, steps};
use super::{Held, StartedBy};
use crate::domain::AiGroup;
use crate::error::AppError;

/// Lines on one page of the log.
pub const PAGE: usize = 40;
/// The most steps a line lists; past this it is a count, not a story.
const MAX_STEPS: i32 = 24;
/// A request that takes longer than this is slow.
const SLOW_MS: i64 = 15_000;

/// Which lines, by how they went.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Went {
    #[default]
    All,
    /// A request of it did not work.
    Badly,
    /// A request of it took longer than [`SLOW_MS`].
    Slowly,
}

/// What the log is narrowed to.
#[derive(Debug, Clone, Default)]
pub struct Filter {
    pub range: Range,
    pub zone: String,
    pub who: Option<StartedBy>,
    pub went: Went,
    /// Keys of [`AiGroup`]; none is all of them.
    pub groups: Vec<String>,
    /// One model, as the table names it (empty: requests from before models were written down).
    pub model: Option<String>,
    /// Only what happened on this day of `zone`, for a bar of the chart that is a day.
    pub day: Option<Date>,
    /// Only what happened from here up to `until`, for a bar that is an hour.
    pub from: Option<OffsetDateTime>,
    pub until: Option<OffsetDateTime>,
    /// Part of a post's title or of a feature's name.
    pub words: String,
    /// Lines that started before this, for "Show older".
    pub before: Option<OffsetDateTime>,
}

/// One step of an answer.
#[derive(Debug, Serialize, Deserialize, PartialEq)]
pub struct Step {
    pub group: String,
    pub outcome: String,
    pub took_ms: Option<i64>,
    pub tokens: i64,
    /// The tools it asked for next, by name.
    pub asked_for: Option<Vec<String>>,
}

#[derive(Debug, Serialize, FromRow)]
pub struct Line {
    /// Names the line for as long as it is on screen.
    pub id: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    pub until: OffsetDateTime,
    pub group: String,
    #[sqlx(skip)]
    pub name: &'static str,
    /// What ran, in the app's words.
    pub label: String,
    /// The post it was about, when that is still there.
    pub slug: Option<String>,
    pub title: Option<String>,
    /// The conversation an answer belongs to.
    pub conversation: Option<Uuid>,
    pub started_by: String,
    pub models: Vec<String>,
    pub requests: i64,
    pub failed: i64,
    pub sent: i64,
    pub back: i64,
    /// How long all of it took; for something that happens again and again, how long one usually took.
    pub took_ms: Option<i64>,
    pub repeats: bool,
    pub slow: bool,
    /// How the last request of it ended.
    pub outcome: String,
    /// How many different texts were sent, of how many that can be told apart.
    pub texts: i64,
    pub texts_of: i64,
    pub held: Option<Json<Held>>,
    /// In order, when there is more than one and few enough to read.
    pub steps: Option<Json<Vec<Step>>>,
}

#[derive(Debug, Serialize)]
pub struct Log {
    pub lines: Vec<Line>,
    pub more: bool,
}

/// `%` and `_` in the owner's words are words, not patterns.
fn escaped(words: &str) -> String {
    words
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

/// When a day of the owner's starts and ends. Not always 24 hours apart: clocks change.
async fn day_in(
    pool: &PgPool,
    day: Date,
    zone: &str,
) -> Result<(Option<OffsetDateTime>, Option<OffsetDateTime>), AppError> {
    Ok(sqlx::query_as(
        "select $1::date::timestamp at time zone $2, ($1::date + 1)::timestamp at time zone $2",
    )
    .bind(day)
    .bind(zone)
    .fetch_one(pool)
    .await?)
}

pub async fn page(pool: &PgPool, filter: &Filter) -> Result<Log, AppError> {
    let (from, until) = match filter.day {
        Some(day) => day_in(pool, day, &filter.zone).await?,
        None => (filter.from, filter.until),
    };
    let since = match from {
        Some(from) => from,
        None => steps(pool, filter.range, &filter.zone)
            .await?
            .first()
            .copied()
            .unwrap_or(OffsetDateTime::UNIX_EPOCH),
    };
    let (features, groups) = AiGroup::columns();
    let words = filter.words.trim();
    let mut lines: Vec<Line> = sqlx::query_as(
        "with asked as ( \
             select c.*, g.grp from ai_calls c \
             join unnest($1::text[], $2::text[]) as g(feature, grp) on g.feature = c.feature \
             where c.created_at >= $3 and ($4::timestamptz is null or c.created_at < $4) \
               and ($5::text is null or c.started_by = $5) \
               and (cardinality($6::text[]) = 0 or g.grp = any($6)) \
               and ($7::text is null or coalesce(c.model, '') = $7)), \
         paused as ( \
             select *, coalesce('run ' || run_id, 'one ' || action_id) as own, \
                    created_at - lag(created_at) over (partition by run_id, action_id, feature, document_id, label, started_by \
                                                       order by created_at, id) as pause from asked), \
         told as ( \
             select *, coalesce(own, concat_ws('|', feature, document_id, label, started_by, \
                    count(*) filter (where pause is null or pause > interval '2 hours') \
                        over (partition by own, feature, document_id, label, started_by order by created_at, id))) as thing \
             from paused), \
         lines as ( \
             select min(id) as id, min(created_at) as at, max(created_at) as until, \
                    (array_agg(grp order by (grp = 'search'), created_at, id))[1] as \"group\", \
                    (array_agg(label order by (grp = 'search'), created_at, id))[1] as label, \
                    (array_agg(document_id) filter (where document_id is not null))[1] as document_id, \
                    (array_agg(run_id) filter (where run_id is not null))[1] as run_id, \
                    coalesce(min(started_by), 'owner') as started_by, \
                    coalesce(array_agg(distinct model) filter (where model is not null), '{}') as models, \
                    count(*) as requests, count(*) filter (where outcome not in ('ok', 'stopped')) as failed, \
                    sum(input_tokens)::int8 as sent, sum(output_tokens)::int8 as back, \
                    case when bool_or(own is not null) then sum(took_ms) \
                         else percentile_cont(0.5) within group (order by took_ms) end::int8 as took_ms, \
                    bool_or(own is null) and count(*) > 1 as repeats, \
                    coalesce(max(took_ms), 0) > $8 as slow, \
                    (array_agg(outcome order by created_at desc, id desc))[1] as outcome, \
                    count(distinct sent_hash) as texts, count(sent_hash) as texts_of, \
                    (array_agg(held order by input_tokens desc) filter (where held is not null))[1] as held, \
                    case when bool_or(own is not null) and count(*) between 2 and $9 then \
                         jsonb_agg(jsonb_build_object('group', grp, 'outcome', outcome, 'took_ms', took_ms, \
                             'tokens', input_tokens + output_tokens, 'asked_for', asked_for) order by created_at, id) end as steps \
             from told group by thing) \
         select l.*, d.slug, d.title, t.thread_id as conversation \
         from lines l left join documents d on d.id = l.document_id \
         left join agent_thread_turns t on t.run_id = l.run_id \
         where ($10::timestamptz is null or l.at < $10) \
           and ($11 = 'all' or ($11 = 'badly' and l.failed > 0) or ($11 = 'slowly' and l.slow)) \
           and ($12 = '' or ' ' || l.label ilike '% ' || $12 || '%' or d.title ilike '%' || $12 || '%' or l.\"group\" = any($13)) \
         order by l.at desc, l.id desc limit $14",
    )
    .bind(&features)
    .bind(&groups)
    .bind(since)
    .bind(until)
    .bind(filter.who.map(StartedBy::key))
    .bind(&filter.groups)
    .bind(&filter.model)
    .bind(SLOW_MS)
    .bind(MAX_STEPS)
    .bind(filter.before)
    .bind(match filter.went {
        Went::All => "all",
        Went::Badly => "badly",
        Went::Slowly => "slowly",
    })
    .bind(escaped(words))
    .bind(AiGroup::named(words))
    .bind(PAGE as i64 + 1)
    .fetch_all(pool)
    .await?;
    let more = lines.len() > PAGE;
    lines.truncate(PAGE);
    for line in &mut lines {
        line.name = AiGroup::by_key(&line.group).map_or("AI", |group| group.name);
    }
    Ok(Log { lines, more })
}
