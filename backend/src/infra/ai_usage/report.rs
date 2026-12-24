//! The figures of Analytics → AI (docs/redesign/AiUsage.html): what used the model, how long it took, what did not work, what
//! runs by itself and how close the key is to its limits. Read from `ai_calls`, which holds no words of anyone.

use std::collections::BTreeMap;

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;

use super::{StartedBy, background, limits, load_features, month_spend};
use crate::domain::{
    AI_GROUPS, AiFeature, AiGroup, AiProviderKind, EmbeddingProviderKind, KeyLimits,
};
use crate::error::AppError;
use crate::infra::ai;

/// How far back the page looks.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Range {
    Day,
    Week,
    #[default]
    Month,
    Quarter,
}

impl Range {
    pub fn parse(key: &str) -> Option<Self> {
        [Range::Day, Range::Week, Range::Month, Range::Quarter]
            .into_iter()
            .find(|range| range.key() == key)
    }

    pub fn key(self) -> &'static str {
        match self {
            Range::Day => "24h",
            Range::Week => "7d",
            Range::Month => "30d",
            Range::Quarter => "90d",
        }
    }

    /// The step of the chart, as a `date_trunc` unit.
    pub(crate) fn step(self) -> &'static str {
        match self {
            Range::Day => "hour",
            Range::Week | Range::Month | Range::Quarter => "day",
        }
    }

    /// How many steps it has, the one going on now included.
    fn steps(self) -> i32 {
        match self {
            Range::Day => 24,
            Range::Week => 7,
            Range::Month => 30,
            Range::Quarter => 90,
        }
    }
}

/// What the page asks for.
#[derive(Debug, Clone)]
pub struct Asked {
    pub range: Range,
    /// `None` for everyone.
    pub who: Option<StartedBy>,
    /// The owner's IANA zone: days and hours are theirs.
    pub zone: String,
}

/// The starts of the range's steps, oldest first. The first is where the range begins.
pub(crate) async fn steps(
    pool: &PgPool,
    range: Range,
    zone: &str,
) -> Result<Vec<OffsetDateTime>, AppError> {
    Ok(sqlx::query_scalar(
        "select (date_trunc($1, now() at time zone $2) - n * ('1 ' || $1)::interval) at time zone $2 \
         from generate_series($3 - 1, 0, -1) n",
    )
    .bind(range.step())
    .bind(zone)
    .bind(range.steps())
    .fetch_all(pool)
    .await?)
}

/// A figure of the range and the same one over as long a time before it. `None` before when nothing was written down then.
#[derive(Debug, Serialize)]
pub struct Figure {
    pub value: i64,
    pub previous: Option<i64>,
    pub spark: Vec<i64>,
}

#[derive(Debug, Serialize)]
pub struct Tokens {
    pub sent: i64,
    pub back: i64,
    pub previous: Option<i64>,
    pub spark: Vec<i64>,
}

/// How long requests that worked took. `None` when none did, or none was timed.
#[derive(Debug, Default, Serialize)]
pub struct Wait {
    pub usual_ms: Option<i64>,
    /// One in ten takes this long or longer.
    pub slow_ms: Option<i64>,
    pub spark: Vec<Option<i64>>,
}

/// One coloured part of one bar.
#[derive(Debug, Clone, Serialize)]
pub struct Cell {
    /// Which step, counted from the first.
    pub step: usize,
    pub group: String,
    pub model: String,
    pub who: String,
    pub requests: i64,
    pub failed: i64,
    pub sent: i64,
    pub back: i64,
    /// Millionths of a dollar at the list price.
    pub cost_micros: i64,
}

/// One row of the table under the chart.
#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Row {
    pub key: String,
    pub name: String,
    pub requests: i64,
    pub failed: i64,
    pub tokens: i64,
    /// Millionths of a dollar at the list price.
    pub cost_micros: i64,
    pub wait_ms: Option<i64>,
}

/// The same requests split three ways.
#[derive(Debug, Default, Serialize)]
pub struct Rows {
    pub feature: Vec<Row>,
    pub model: Vec<Row>,
    pub who: Vec<Row>,
}

/// How many requests ended a way that is not a good one.
#[derive(Debug, Serialize, FromRow)]
pub struct Failure {
    pub outcome: String,
    pub requests: i64,
}

/// How often a job got something out of what it asked.
#[derive(Debug, Serialize, PartialEq)]
pub struct Useful {
    pub times: i64,
    pub of: i64,
}

/// Something that sends requests by itself.
#[derive(Debug, Serialize)]
pub struct Job {
    pub key: &'static str,
    pub on: bool,
    pub requests: i64,
    pub tokens: i64,
    /// `None` when nobody judges it, or nothing was judged yet.
    pub useful: Option<Useful>,
}

#[derive(Debug, Serialize)]
pub struct Meter {
    pub used: i64,
    pub limit: Option<u32>,
}

/// Another model of the same key, which has limits of its own.
#[derive(Debug, Serialize)]
pub struct OtherModel {
    pub name: &'static str,
    pub model: String,
    pub used: i64,
    pub limit: u32,
}

/// Where the key stands now.
#[derive(Debug, Serialize)]
pub struct Key {
    pub provider: AiProviderKind,
    pub model: String,
    /// A free key of Google's, as far as the limits known say.
    pub free: bool,
    pub today: Meter,
    pub minute: Meter,
    pub minute_tokens: Meter,
    /// The provider said the day is used up, or the count reached the limit.
    pub used_up: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub day_ends: OffsetDateTime,
    pub others: Vec<OtherModel>,
}

#[derive(Debug, Serialize)]
pub struct Paid {
    /// What the range would cost at the provider's list price.
    pub list_usd: f64,
    pub month_usd: f64,
    pub cap_cents: u32,
}

#[derive(Debug, Serialize)]
pub struct Report {
    pub range: &'static str,
    /// Whether a model is connected at all.
    pub connected: bool,
    /// When the first request was ever written down.
    #[serde(with = "time::serde::rfc3339::option")]
    pub first_at: Option<OffsetDateTime>,
    pub step: &'static str,
    /// Where each bar starts.
    #[serde(serialize_with = "rfc3339_list")]
    pub steps: Vec<OffsetDateTime>,
    /// Requests of the range by who set them going, whatever the page is narrowed to.
    pub started: BTreeMap<String, i64>,
    pub requests: Figure,
    pub tokens: Tokens,
    pub wait: Wait,
    pub failed: Figure,
    pub cells: Vec<Cell>,
    pub rows: Rows,
    pub failures: Vec<Failure>,
    pub jobs: Vec<Job>,
    pub glossary_weekly: bool,
    #[serde(with = "time::serde::rfc3339::option")]
    pub held_until: Option<OffsetDateTime>,
    /// `None` when no model is connected.
    pub key: Option<Key>,
    pub paid: Paid,
}

fn rfc3339_list<S: serde::Serializer>(
    steps: &[OffsetDateTime],
    serializer: S,
) -> Result<S::Ok, S::Error> {
    use serde::ser::{Error, SerializeSeq};
    use time::format_description::well_known::Rfc3339;
    let mut list = serializer.serialize_seq(Some(steps.len()))?;
    for step in steps {
        list.serialize_element(&step.format(&Rfc3339).map_err(S::Error::custom)?)?;
    }
    list.end()
}

/// The rows of a range that went to a model, with the group each belongs to: `$1` and `$2` are [`AiGroup::columns`], `$3` the
/// range's start and `$4` who, or null.
macro_rules! asked {
    () => {
        "with asked as ( \
             select c.*, g.grp from ai_calls c \
             join unnest($1::text[], $2::text[]) as g(feature, grp) on g.feature = c.feature \
             where c.created_at >= $3 and ($4::text is null or c.started_by = $4)) "
    };
}

#[derive(FromRow)]
struct CellRow {
    at: OffsetDateTime,
    grp: String,
    model: String,
    who: String,
    requests: i64,
    failed: i64,
    sent: i64,
    back: i64,
    cost_usd: f64,
}

#[derive(FromRow)]
struct WaitRow {
    by: i32,
    grp: Option<String>,
    model: Option<String>,
    who: Option<String>,
    at: Option<OffsetDateTime>,
    usual: f64,
    slow: f64,
}

#[derive(FromRow)]
struct Before {
    requests: i64,
    failed: i64,
    tokens: i64,
}

struct Reader<'a> {
    pool: &'a PgPool,
    features: Vec<&'static str>,
    groups: Vec<&'static str>,
    since: OffsetDateTime,
    who: Option<&'static str>,
}

impl Reader<'_> {
    /// Requests and tokens per step, feature, model and starter, for everyone: the page counts who started them too.
    async fn cells(&self, step: &str, zone: &str) -> Result<Vec<CellRow>, AppError> {
        Ok(sqlx::query_as(concat!(
            asked!(),
            "select date_trunc($5, created_at at time zone $6) at time zone $6 as at, grp, \
                    coalesce(model, '') as model, coalesce(started_by, 'owner') as who, count(*) as requests, \
                    count(*) filter (where outcome not in ('ok', 'stopped')) as failed, \
                    sum(input_tokens)::int8 as sent, sum(output_tokens)::int8 as back, \
                    coalesce(sum(cost_usd), 0)::float8 as cost_usd \
             from asked group by 1, 2, 3, 4 order by 1"
        ))
        .bind(&self.features)
        .bind(&self.groups)
        .bind(self.since)
        .bind(None::<&str>)
        .bind(step)
        .bind(zone)
        .fetch_all(self.pool)
        .await?)
    }

    /// Waits of all of them, of each row of the three tables, and of each step. A median cannot be put together from parts,
    /// so each is read on its own.
    async fn waits(&self, step: &str, zone: &str) -> Result<Vec<WaitRow>, AppError> {
        Ok(sqlx::query_as(concat!(
            asked!(),
            ", timed as (select grp, coalesce(model, '') as model, coalesce(started_by, 'owner') as who, took_ms, \
                    date_trunc($5, created_at at time zone $6) at time zone $6 as at \
                    from asked where took_ms is not null and outcome = 'ok') \
             select grouping(grp, model, who, at) as by, grp, model, who, at, \
                    percentile_cont(0.5) within group (order by took_ms)::float8 as usual, \
                    percentile_cont(0.9) within group (order by took_ms)::float8 as slow \
             from timed group by grouping sets ((), (grp), (model), (who), (at)) having count(*) > 0"
        ))
        .bind(&self.features)
        .bind(&self.groups)
        .bind(self.since)
        .bind(self.who)
        .bind(step)
        .bind(zone)
        .fetch_all(self.pool)
        .await?)
    }

    async fn failures(&self) -> Result<Vec<Failure>, AppError> {
        Ok(sqlx::query_as(concat!(
            asked!(),
            "select outcome, count(*) as requests from asked where outcome not in ('ok', 'stopped') \
             group by outcome order by count(*) desc, outcome"
        ))
        .bind(&self.features)
        .bind(&self.groups)
        .bind(self.since)
        .bind(self.who)
        .fetch_all(self.pool)
        .await?)
    }

    /// The same length of time before the range, from the requests still kept and the totals of the days that are not.
    async fn before(&self) -> Result<Option<Before>, AppError> {
        let before: Before = sqlx::query_as(
            "with span as (select $2::timestamptz as since, $2::timestamptz - (now() - $2::timestamptz) as before_that), \
             parts as ( \
                 select count(*) as requests, count(*) filter (where outcome not in ('ok', 'stopped')) as failed, \
                        sum(input_tokens + output_tokens) as tokens \
                 from ai_calls, span where feature = any($1) and created_at >= before_that and created_at < since \
                      and ($3::text is null or started_by = $3) \
                 union all \
                 select sum(requests), sum(failed), sum(input_tokens + output_tokens) from ai_call_days, span \
                 where feature = any($1) and day >= before_that::date and day < since::date \
                       and ($3::text is null or started_by = $3)) \
             select coalesce(sum(requests), 0)::int8 as requests, coalesce(sum(failed), 0)::int8 as failed, \
                    coalesce(sum(tokens), 0)::int8 as tokens from parts",
        )
        .bind(&self.features)
        .bind(self.since)
        .bind(self.who)
        .fetch_one(self.pool)
        .await?;
        Ok((before.requests > 0).then_some(before))
    }

    /// Requests and tokens a feature sent by itself, and how often that came to something.
    async fn job(&self, key: &'static str, on: bool, judged: Judged) -> Result<Job, AppError> {
        let (requests, tokens, times, of): (i64, i64, i64, i64) = sqlx::query_as(match judged {
            // The same text gives the same hash, so what differs is what had changed.
            Judged::ByItsText => concat!(
                asked!(),
                "select count(*), coalesce(sum(input_tokens + output_tokens), 0)::int8, \
                        count(distinct (document_id, sent_hash)) filter (where sent_hash is not null), count(sent_hash) \
                 from asked where grp = $5"
            ),
            Judged::ByWhatCameOfIt => concat!(
                asked!(),
                "select count(*), coalesce(sum(input_tokens + output_tokens), 0)::int8, \
                        count(distinct action_id) filter (where useful), \
                        count(distinct action_id) filter (where useful is not null) \
                 from asked where grp = $5"
            ),
        })
        .bind(&self.features)
        .bind(&self.groups)
        .bind(self.since)
        .bind(StartedBy::Itself.key())
        .bind(key)
        .fetch_one(self.pool)
        .await?;
        Ok(Job {
            key,
            on,
            requests,
            tokens,
            useful: (of > 0).then_some(Useful { times, of }),
        })
    }
}

#[derive(Clone, Copy)]
enum Judged {
    ByItsText,
    ByWhatCameOfIt,
}

fn whole(ms: f64) -> i64 {
    ms.round() as i64
}

fn name_of_group(key: &str) -> String {
    AiGroup::by_key(key)
        .map_or(key, |group| group.name)
        .to_owned()
}

fn name_of_model(model: &str) -> String {
    if model.is_empty() {
        "Not written down".to_owned()
    } else {
        model.to_owned()
    }
}

fn name_of_who(who: &str) -> String {
    match who {
        "reader" => "Readers",
        "itself" => "By itself",
        _ => "You",
    }
    .to_owned()
}

/// Adds the cells up by one of their sides, the one that used most tokens first.
fn rows_by(
    cells: &[Cell],
    side: impl Fn(&Cell) -> &str,
    name: impl Fn(&str) -> String,
    waits: &BTreeMap<String, i64>,
) -> Vec<Row> {
    let mut rows: BTreeMap<&str, Row> = BTreeMap::new();
    for cell in cells {
        let key = side(cell);
        let row = rows.entry(key).or_insert_with(|| Row {
            key: key.to_owned(),
            name: name(key),
            wait_ms: waits.get(key).copied(),
            ..Row::default()
        });
        row.requests += cell.requests;
        row.failed += cell.failed;
        row.tokens += cell.sent + cell.back;
        row.cost_micros += cell.cost_micros;
    }
    let mut rows: Vec<Row> = rows.into_values().collect();
    rows.sort_by_key(|row| std::cmp::Reverse((row.tokens, row.requests)));
    rows
}

pub async fn report(pool: &PgPool, asked: &Asked) -> Result<Report, AppError> {
    let (features, groups) = AiGroup::columns();
    let mut starts = steps(pool, asked.range, &asked.zone).await?;
    let first_at: Option<OffsetDateTime> = sqlx::query_scalar(
        "select least((select min(created_at) from ai_calls where feature = any($1)), \
                      (select min(day)::timestamp at time zone 'utc' from ai_call_days where feature = any($1)))",
    )
    .bind(&features)
    .fetch_one(pool)
    .await?;
    // A site that asked for the first time this week is not drawn with three empty weeks before it.
    if let Some(first) = first_at {
        let empty = starts.iter().filter(|start| **start <= first).count();
        starts.drain(..empty.saturating_sub(1));
    } else {
        starts.drain(..starts.len().saturating_sub(1));
    }
    let Some(since) = starts.first().copied() else {
        return Err(AppError::Validation("the range has no steps".to_owned()));
    };
    let reader = Reader {
        pool,
        features,
        groups,
        since,
        who: asked.who.map(StartedBy::key),
    };
    let step = asked.range.step();
    let settings = ai::load_settings(pool).await?;
    let connected = ai::resolve_api_key(&settings).is_some();
    let switches = load_features(pool).await;
    let all = reader.cells(step, &asked.zone).await?;
    let waits = reader.waits(step, &asked.zone).await?;
    let before = reader.before().await?;

    let mut started: BTreeMap<String, i64> = ["owner", "reader", "itself"]
        .map(|who| (who.to_owned(), 0))
        .into();
    let mut cells = Vec::new();
    let mut list_usd = 0.0;
    for row in all {
        *started.entry(row.who.clone()).or_default() += row.requests;
        if reader.who.is_some_and(|who| who != row.who) {
            continue;
        }
        list_usd += row.cost_usd;
        // A clock change can put a request in an hour the plain steps skip; it belongs to the one before.
        let step = starts
            .partition_point(|start| *start <= row.at)
            .saturating_sub(1);
        cells.push(Cell {
            step,
            group: row.grp,
            model: row.model,
            who: row.who,
            requests: row.requests,
            failed: row.failed,
            sent: row.sent,
            back: row.back,
            cost_micros: (row.cost_usd * 1e6).round() as i64,
        });
    }
    let sum = |of: fn(&Cell) -> i64| cells.iter().map(of).sum::<i64>();
    let spark = |of: fn(&Cell) -> i64| {
        let mut line = vec![0; starts.len()];
        for cell in &cells {
            line[cell.step] += of(cell);
        }
        line
    };

    // `grouping()` sets a bit for each side a row is NOT split by, the first side highest.
    let waits_by = |bits: i32, side: fn(&WaitRow) -> Option<&String>| -> BTreeMap<String, i64> {
        waits
            .iter()
            .filter(|row| row.by == bits)
            .filter_map(|row| Some((side(row)?.clone(), whole(row.usual))))
            .collect()
    };
    let rows = Rows {
        feature: rows_by(
            &cells,
            |cell| &cell.group,
            name_of_group,
            &waits_by(0b0111, |row| row.grp.as_ref()),
        ),
        model: rows_by(
            &cells,
            |cell| &cell.model,
            name_of_model,
            &waits_by(0b1011, |row| row.model.as_ref()),
        ),
        who: rows_by(
            &cells,
            |cell| &cell.who,
            name_of_who,
            &waits_by(0b1101, |row| row.who.as_ref()),
        ),
    };
    let overall = waits.iter().find(|row| row.by == 0b1111);
    let wait = Wait {
        usual_ms: overall.map(|row| whole(row.usual)),
        slow_ms: overall.map(|row| whole(row.slow)),
        spark: starts
            .iter()
            .map(|start| {
                waits
                    .iter()
                    .find(|row| row.at.as_ref() == Some(start))
                    .map(|row| whole(row.usual))
            })
            .collect(),
    };

    let mut jobs = vec![
        reader
            .job(
                "search",
                switches.is_on(AiFeature::Passages),
                Judged::ByItsText,
            )
            .await?,
        reader
            .job(
                "glossary",
                switches.is_on(AiFeature::Glossary),
                Judged::ByWhatCameOfIt,
            )
            .await?,
        reader
            .job(
                "wording",
                switches.is_on(AiFeature::Brief),
                Judged::ByWhatCameOfIt,
            )
            .await?,
    ];
    let routines = reader
        .job(
            "assistant",
            switches.is_on(AiFeature::Agent),
            Judged::ByWhatCameOfIt,
        )
        .await?;
    if routines.requests > 0 {
        jobs.push(routines);
    }

    Ok(Report {
        range: asked.range.key(),
        connected,
        first_at,
        step,
        started,
        requests: Figure {
            value: sum(|cell| cell.requests),
            previous: before.as_ref().map(|before| before.requests),
            spark: spark(|cell| cell.requests),
        },
        tokens: Tokens {
            sent: sum(|cell| cell.sent),
            back: sum(|cell| cell.back),
            previous: before.as_ref().map(|before| before.tokens),
            spark: spark(|cell| cell.sent + cell.back),
        },
        wait,
        failed: Figure {
            value: sum(|cell| cell.failed),
            previous: before.as_ref().map(|before| before.failed),
            spark: spark(|cell| cell.failed),
        },
        rows,
        cells,
        steps: starts,
        failures: reader.failures().await?,
        jobs,
        glossary_weekly: switches.glossary_weekly,
        held_until: background::held_until(pool).await?,
        key: if connected {
            Some(key_now(pool, &settings).await?)
        } else {
            None
        },
        paid: Paid {
            list_usd,
            month_usd: month_spend(pool).await?,
            cap_cents: switches.monthly_cap_cents,
        },
    })
}

/// What one model of the key was asked since its day started. A refused request does not count against the day.
#[derive(Debug, Clone, Default, FromRow)]
pub struct ModelDay {
    pub today: i64,
    pub minute: i64,
    pub minute_tokens: i64,
    /// Whether the last word of the provider was that the day is used up.
    pub refused: bool,
}

pub async fn model_day(
    pool: &PgPool,
    model: &str,
    day_started: OffsetDateTime,
) -> Result<ModelDay, AppError> {
    Ok(sqlx::query_as(
        "select count(*) filter (where counted) as today, \
                count(*) filter (where counted and just_now) as minute, \
                coalesce(sum(input_tokens) filter (where just_now), 0)::int8 as minute_tokens, \
                coalesce(max(created_at) filter (where outcome = 'day_used_up') \
                         > coalesce(max(created_at) filter (where outcome = 'ok'), '-infinity'), false) as refused \
         from (select *, outcome not in ('rate_limited', 'day_used_up') as counted, \
                      created_at > now() - interval '1 minute' as just_now \
               from ai_calls where model = $1 and created_at >= $2) c",
    )
    .bind(model)
    .bind(day_started)
    .fetch_one(pool)
    .await?)
}

async fn key_now(pool: &PgPool, settings: &crate::domain::AiSettings) -> Result<Key, AppError> {
    let now = OffsetDateTime::now_utc();
    let day = limits::key_day(settings.provider, now);
    let stored = limits::load(pool).await;
    let used = model_day(pool, &settings.model, day.started).await?;
    let limit = stored.for_chat(settings.provider, &settings.model);

    let mut others = Vec::new();
    let fast = settings.clone().fast_route();
    if !fast.same_model(settings)
        && let Some(most) = stored.for_chat(fast.provider, &fast.model).requests_per_day
    {
        let its_day = limits::key_day(fast.provider, now);
        others.push(OtherModel {
            name: "Readers' model",
            used: model_day(pool, &fast.model, its_day.started).await?.today,
            model: fast.model,
            limit: most,
        });
    }
    let embedding = ai::embeddings::load_settings(pool).await;
    let its_day = match embedding.provider {
        EmbeddingProviderKind::Gemini => limits::key_day(AiProviderKind::Gemini, now),
        EmbeddingProviderKind::Voyage | EmbeddingProviderKind::OpenAi => {
            limits::key_day(AiProviderKind::OpenAi, now)
        }
    };
    if let Some(most) = stored
        .for_embeddings(embedding.provider, &embedding.model)
        .requests_per_day
    {
        others.push(OtherModel {
            name: AI_GROUPS[1].name,
            used: model_day(pool, &embedding.model, its_day.started)
                .await?
                .today,
            model: embedding.model,
            limit: most,
        });
    }
    Ok(Key {
        provider: settings.provider,
        model: settings.model.clone(),
        free: KeyLimits::of_chat(settings.provider) != KeyLimits::default(),
        used_up: used.refused
            || limit
                .requests_per_day
                .is_some_and(|most| used.today >= i64::from(most)),
        today: Meter {
            used: used.today,
            limit: limit.requests_per_day,
        },
        minute: Meter {
            used: used.minute,
            limit: limit.requests_per_minute,
        },
        minute_tokens: Meter {
            used: used.minute_tokens,
            limit: limit.tokens_per_minute,
        },
        day_ends: day.ends,
        others,
    })
}
