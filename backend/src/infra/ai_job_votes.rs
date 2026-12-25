//! What the owner makes of the light model's work, one kind of job at a time, and the kinds it has lost for it (ADR
//! 2026-12-25-light-model-for-small-work). Only the model that is the light one now is judged, on its newest work.

use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::domain::{AiSettings, COUNTED, Score, SmallJob};
use crate::error::AppError;
use crate::infra::agent::assistant::Audience;

/// When a kind was given back to the light model, in `site_settings`: a map from the kind to the moment. What it was turned down
/// for before that no longer counts.
const GIVEN_BACK_KEY: &str = "ai_jobs_given_back";
/// Work older than this no longer counts, so a kind that was lost is tried again some day.
const COUNTED_DAYS: i32 = 90;

/// How the light model does at one kind of job.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct JobScore {
    pub job: SmallJob,
    #[serde(flatten)]
    pub score: Score,
    /// Whether the job goes to the owner's own model for it.
    pub moved: bool,
}

/// Every kind the owner decided on lately, for the light model of `settings`; none without one.
pub async fn scores(pool: &PgPool, settings: &AiSettings) -> Result<Vec<JobScore>, AppError> {
    let Some(light) = settings.light_model() else {
        return Ok(Vec::new());
    };
    let rows: Vec<(String, i64, i64)> = sqlx::query_as(
        "with given as (select coalesce((select value from site_settings where key = $4), '{}'::jsonb) as back), \
         newest as ( \
             select job, good, row_number() over (partition by job order by created_at desc, id desc) as place \
             from ai_job_votes, given \
             where model = $1 and created_at >= now() - make_interval(days => $2) \
                   and created_at > coalesce((back ->> job)::timestamptz, '-infinity')) \
         select job, count(*), count(*) filter (where not good) from newest where place <= $3 group by job order by job",
    )
    .bind(&light.model)
    .bind(COUNTED_DAYS)
    .bind(i64::from(COUNTED))
    .bind(GIVEN_BACK_KEY)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .filter_map(|(job, decided, turned_down)| {
            let score = Score {
                decided: u32::try_from(decided).ok()?,
                turned_down: u32::try_from(turned_down).ok()?,
            };
            Some(JobScore {
                job: SmallJob::parse(&job)?,
                score,
                moved: score.is_lost(),
            })
        })
        .collect())
}

/// The kinds the light model has lost. A failure to read them takes nothing from it: the score is a refinement of the rules.
pub async fn lost(pool: &PgPool, settings: &AiSettings) -> BTreeSet<SmallJob> {
    match scores(pool, settings).await {
        Ok(scores) => scores
            .into_iter()
            .filter(|one| one.moved)
            .map(|one| one.job)
            .collect(),
        Err(error) => {
            tracing::warn!(%error, "the light model's scores could not be read");
            BTreeSet::new()
        }
    }
}

/// Counts what the owner made of one piece of the editor's help.
pub async fn vote(pool: &PgPool, job: SmallJob, model: &str, good: bool) -> Result<(), AppError> {
    sqlx::query("insert into ai_job_votes (job, model, good) values ($1, $2, $3)")
        .bind(job.key())
        .bind(model)
        .bind(good)
        .execute(pool)
        .await?;
    Ok(())
}

/// How the owner's say on a chat answer adds to what they said of it before.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Say {
    /// A thumb: their opinion of the whole answer, in place of any before it.
    Whole(bool),
    /// One change allowed or refused: an answer with a refused one stays turned down.
    OneChange(bool),
}

/// Counts what the owner said of the answer of `run`, when the light model gave the whole of it.
pub async fn vote_on_run(
    pool: &PgPool,
    settings: &AiSettings,
    run: Uuid,
    say: Say,
) -> Result<(), AppError> {
    let Some(light) = settings.light_model() else {
        return Ok(());
    };
    let (good, replaces, is_change) = match say {
        Say::Whole(good) => (good, true, false),
        Say::OneChange(good) => (good, false, true),
    };
    sqlx::query(
        "insert into ai_job_votes (job, model, good, run_id) \
         select case when $6 or exists (select 1 from action_journal where run_id = $1) then $7 else $8 end, $2, $3, $1 \
         from ai_calls where run_id = $1 and agent = $5 having count(*) > 0 and bool_and(model = $2) \
         on conflict (run_id) do update set good = excluded.good and ($4 or ai_job_votes.good), \
             job = case when $6 then excluded.job else ai_job_votes.job end",
    )
    .bind(run)
    .bind(&light.model)
    .bind(good)
    .bind(replaces)
    .bind(Audience::Admin.agent_name())
    .bind(is_change)
    .bind(SmallJob::Change.key())
    .bind(SmallJob::Question.key())
    .execute(pool)
    .await?;
    Ok(())
}

/// Takes the owner's say on a chat answer back.
pub async fn take_back(pool: &PgPool, run: Uuid) -> Result<(), AppError> {
    sqlx::query("delete from ai_job_votes where run_id = $1")
        .bind(run)
        .execute(pool)
        .await?;
    Ok(())
}

/// Gives a kind back to the light model: its count begins again.
pub async fn give_back(pool: &PgPool, job: SmallJob) -> Result<(), AppError> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, jsonb_build_object($2::text, now())) \
         on conflict (key) do update set value = site_settings.value || excluded.value, updated_at = now()",
    )
    .bind(GIVEN_BACK_KEY)
    .bind(job.key())
    .execute(pool)
    .await?;
    Ok(())
}

/// The models that answered each of `runs`, in the order they came, while the owner has the light one start.
pub async fn models_of_runs(
    pool: &PgPool,
    runs: &[Uuid],
) -> Result<BTreeMap<Uuid, Vec<String>>, AppError> {
    let rows: Vec<(Uuid, String, OffsetDateTime)> = sqlx::query_as(
        "select run_id, model, min(created_at) as first from ai_calls \
         where run_id = any($1) and agent = $2 and outcome = 'ok' and model is not null group by run_id, model order by first",
    )
    .bind(runs)
    .bind(Audience::Admin.agent_name())
    .fetch_all(pool)
    .await?;
    let mut models: BTreeMap<Uuid, Vec<String>> = BTreeMap::new();
    for (run, model, _) in rows {
        models.entry(run).or_default().push(model);
    }
    Ok(models)
}
