//! Writing jobs as they are kept: the plan, and how far each part and section has got.

use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::domain::drafting::{Brief, JobState, Make, Plan};
use crate::error::AppError;
use crate::infra::agent::web_pack::Report;

/// How many jobs the list shows.
const RECENT: i64 = 20;

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum SectionState {
    Waiting,
    Writing,
    Done,
    Failed,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct SectionRow {
    pub part: i32,
    pub position: i32,
    pub state: SectionState,
    pub words: i32,
    pub note: Option<String>,
}

#[derive(Debug, Clone)]
pub struct Job {
    pub id: Uuid,
    /// The chat run that offered it, when one did.
    pub run: Option<Uuid>,
    pub owner: Uuid,
    pub brief: Brief,
    pub plan: Plan,
    pub state: JobState,
    pub pause_reason: Option<String>,
    pub resume_at: Option<OffsetDateTime>,
    pub stop_after: Option<i32>,
    pub guidance: Vec<String>,
    pub waits: i32,
    pub created_at: OffsetDateTime,
    pub started_at: Option<OffsetDateTime>,
    pub finished_at: Option<OffsetDateTime>,
    /// The draft of each part that has one.
    pub slugs: Vec<Option<String>>,
    /// What was read for each part that has been looked into.
    pub research: Vec<Option<Report>>,
    pub sections: Vec<SectionRow>,
}

impl Job {
    /// The first section still to be written, within the parts this run is to write.
    pub fn next_section(&self) -> Option<&SectionRow> {
        self.sections.iter().find(|section| {
            section.state == SectionState::Waiting
                && self.stop_after.is_none_or(|parts| section.part < parts)
        })
    }

    pub fn has_waiting(&self) -> bool {
        self.sections
            .iter()
            .any(|section| section.state == SectionState::Waiting)
    }
}

#[derive(sqlx::FromRow)]
struct JobRow {
    id: Uuid,
    run_id: Option<Uuid>,
    owner_id: Uuid,
    brief: sqlx::types::Json<Brief>,
    plan: sqlx::types::Json<Plan>,
    state: JobState,
    pause_reason: Option<String>,
    resume_at: Option<OffsetDateTime>,
    stop_after: Option<i32>,
    guidance: Vec<String>,
    waits: i32,
    created_at: OffsetDateTime,
    started_at: Option<OffsetDateTime>,
    finished_at: Option<OffsetDateTime>,
}

pub async fn create(
    pool: &PgPool,
    owner: Uuid,
    brief: &Brief,
    plan: &Plan,
) -> Result<Uuid, AppError> {
    let id = Uuid::now_v7();
    let mut tx = pool.begin().await?;
    sqlx::query("insert into drafting_jobs (id, owner_id, brief, plan) values ($1, $2, $3, $4)")
        .bind(id)
        .bind(owner)
        .bind(sqlx::types::Json(brief))
        .bind(sqlx::types::Json(plan))
        .execute(&mut *tx)
        .await?;
    lay_out(&mut tx, id, plan).await?;
    tx.commit().await?;
    Ok(id)
}

/// A job that waits for the owner's choices: its plan is empty until they give them.
pub async fn offer(
    pool: &PgPool,
    owner: Uuid,
    run: Option<Uuid>,
    brief: &Brief,
) -> Result<Uuid, AppError> {
    let id = Uuid::now_v7();
    let plan = Plan::none(brief.make.unwrap_or(Make::Article));
    sqlx::query(
        "insert into drafting_jobs (id, owner_id, run_id, brief, plan, state) values ($1, $2, $3, $4, $5, 'asking')",
    )
    .bind(id)
    .bind(owner)
    .bind(run)
    .bind(sqlx::types::Json(brief))
    .bind(sqlx::types::Json(plan))
    .execute(pool)
    .await?;
    Ok(id)
}

/// The rows of a plan's parts and sections, all still to be written.
async fn lay_out(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    job: Uuid,
    plan: &Plan,
) -> Result<(), AppError> {
    for (part, planned) in (0_i32..).zip(&plan.parts) {
        sqlx::query("insert into drafting_parts (job_id, part) values ($1, $2)")
            .bind(job)
            .bind(part)
            .execute(&mut **tx)
            .await?;
        for position in (0_i32..).take(planned.sections.len()) {
            sqlx::query(
                "insert into drafting_sections (job_id, part, position) values ($1, $2, $3)",
            )
            .bind(job)
            .bind(part)
            .bind(position)
            .execute(&mut **tx)
            .await?;
        }
    }
    Ok(())
}

/// Puts a plan in place of none, or of one that nothing has been written from, with the brief it answers. `false` when
/// the job has started.
pub async fn replace_plan(
    pool: &PgPool,
    job: Uuid,
    brief: &Brief,
    plan: &Plan,
) -> Result<bool, AppError> {
    let mut tx = pool.begin().await?;
    let changed = sqlx::query(
        "update drafting_jobs set brief = $2, plan = $3, state = 'planned', updated_at = now() \
         where id = $1 and state in ('asking', 'planned')",
    )
    .bind(job)
    .bind(sqlx::types::Json(brief))
    .bind(sqlx::types::Json(plan))
    .execute(&mut *tx)
    .await?;
    if changed.rows_affected() == 0 {
        return Ok(false);
    }
    // These rows only mirror a plan that has not been started, so there is no work in them to keep.
    sqlx::query("delete from drafting_parts where job_id = $1")
        .bind(job)
        .execute(&mut *tx)
        .await?;
    sqlx::query("delete from drafting_sections where job_id = $1")
        .bind(job)
        .execute(&mut *tx)
        .await?;
    lay_out(&mut tx, job, plan).await?;
    tx.commit().await?;
    Ok(true)
}

pub async fn get(pool: &PgPool, id: Uuid) -> Result<Option<Job>, AppError> {
    let Some(row) = sqlx::query_as::<_, JobRow>(
        "select id, run_id, owner_id, brief, plan, state, pause_reason, resume_at, stop_after, guidance, waits, \
         created_at, started_at, finished_at from drafting_jobs where id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    else {
        return Ok(None);
    };
    let parts = sqlx::query_as::<_, (Option<String>, Option<sqlx::types::Json<Report>>)>(
        "select slug, research from drafting_parts where job_id = $1 order by part",
    )
    .bind(id)
    .fetch_all(pool)
    .await?;
    let (slugs, research) = parts
        .into_iter()
        .map(|(slug, research)| (slug, research.map(|json| json.0)))
        .unzip();
    let sections = sqlx::query_as::<_, SectionRow>(
        "select part, position, state, words, note from drafting_sections where job_id = $1 order by part, position",
    )
    .bind(id)
    .fetch_all(pool)
    .await?;
    Ok(Some(Job {
        id: row.id,
        run: row.run_id,
        owner: row.owner_id,
        brief: row.brief.0,
        plan: row.plan.0,
        state: row.state,
        pause_reason: row.pause_reason,
        resume_at: row.resume_at,
        stop_after: row.stop_after,
        guidance: row.guidance,
        waits: row.waits,
        created_at: row.created_at,
        started_at: row.started_at,
        finished_at: row.finished_at,
        slugs,
        research,
        sections,
    }))
}

/// The latest jobs, newest first.
pub async fn recent(pool: &PgPool) -> Result<Vec<Job>, AppError> {
    let ids = sqlx::query_scalar::<_, Uuid>(
        "select id from drafting_jobs order by created_at desc limit $1",
    )
    .bind(RECENT)
    .fetch_all(pool)
    .await?;
    let mut jobs = Vec::with_capacity(ids.len());
    for id in ids {
        jobs.extend(get(pool, id).await?);
    }
    Ok(jobs)
}

/// The jobs the chat runs `runs` offered, oldest first.
pub async fn offered_by(pool: &PgPool, runs: &[Uuid]) -> Result<Vec<Job>, AppError> {
    let ids = sqlx::query_scalar::<_, Uuid>(
        "select id from drafting_jobs where run_id = any($1) order by created_at",
    )
    .bind(runs)
    .fetch_all(pool)
    .await?;
    let mut jobs = Vec::with_capacity(ids.len());
    for id in ids {
        jobs.extend(get(pool, id).await?);
    }
    Ok(jobs)
}

/// Moves a job on, only if it is still where `from` says, so two requests cannot both move it.
pub async fn move_state(
    pool: &PgPool,
    job: Uuid,
    from: JobState,
    to: JobState,
    pause: Option<(&str, Option<OffsetDateTime>)>,
) -> Result<bool, AppError> {
    let changed = sqlx::query(
        "update drafting_jobs set state = $3, pause_reason = $4, resume_at = $5, updated_at = now(), \
         started_at = case when $3 = 'writing' then coalesce(started_at, now()) else started_at end, \
         finished_at = case when $3 in ('done', 'stopped') then now() else null end \
         where id = $1 and state = $2",
    )
    .bind(job)
    .bind(from)
    .bind(to)
    .bind(pause.map(|(reason, _)| reason))
    .bind(pause.and_then(|(_, resume_at)| resume_at))
    .execute(pool)
    .await?;
    Ok(changed.rows_affected() > 0)
}

pub async fn set_stop_after(pool: &PgPool, job: Uuid, parts: Option<i32>) -> Result<(), AppError> {
    sqlx::query("update drafting_jobs set stop_after = $2 where id = $1")
        .bind(job)
        .bind(parts)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn add_guidance(pool: &PgPool, job: Uuid, line: &str) -> Result<(), AppError> {
    sqlx::query(
        "update drafting_jobs set guidance = array_append(guidance, $2), updated_at = now() where id = $1",
    )
    .bind(job)
    .bind(line)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn set_waits(pool: &PgPool, job: Uuid, waits: i32) -> Result<(), AppError> {
    sqlx::query("update drafting_jobs set waits = $2 where id = $1")
        .bind(job)
        .bind(waits)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn set_slug(pool: &PgPool, job: Uuid, part: i32, slug: &str) -> Result<(), AppError> {
    sqlx::query("update drafting_parts set slug = $3 where job_id = $1 and part = $2")
        .bind(job)
        .bind(part)
        .bind(slug)
        .execute(pool)
        .await?;
    Ok(())
}

/// Keeps what was read for a part, so a restart or a pause does not look it up again.
pub async fn set_research(
    pool: &PgPool,
    job: Uuid,
    part: i32,
    research: &Report,
) -> Result<(), AppError> {
    sqlx::query("update drafting_parts set research = $3 where job_id = $1 and part = $2")
        .bind(job)
        .bind(part)
        .bind(sqlx::types::Json(research))
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn mark_section(
    pool: &PgPool,
    job: Uuid,
    part: i32,
    position: i32,
    state: SectionState,
    words: i32,
    note: Option<&str>,
) -> Result<(), AppError> {
    sqlx::query(
        "update drafting_sections set state = $4, words = $5, note = $6 \
         where job_id = $1 and part = $2 and position = $3",
    )
    .bind(job)
    .bind(part)
    .bind(position)
    .bind(state)
    .bind(words)
    .bind(note)
    .execute(pool)
    .await?;
    Ok(())
}

/// Puts failed sections back in line, for "try those again".
pub async fn retry_failed(pool: &PgPool, job: Uuid) -> Result<u64, AppError> {
    Ok(sqlx::query(
        "update drafting_sections set state = 'waiting', note = null where job_id = $1 and state = 'failed'",
    )
    .bind(job)
    .execute(pool)
    .await?
    .rows_affected())
}

/// After a restart nothing is being written, whatever the rows say.
pub async fn release_interrupted(pool: &PgPool) -> Result<u64, AppError> {
    Ok(
        sqlx::query("update drafting_sections set state = 'waiting' where state = 'writing'")
            .execute(pool)
            .await?
            .rows_affected(),
    )
}

/// The job to work on now: the oldest one being written, after waking any pause whose time has come.
pub async fn due(pool: &PgPool) -> Result<Option<Uuid>, AppError> {
    sqlx::query(
        "update drafting_jobs set state = 'writing', pause_reason = null, resume_at = null, updated_at = now() \
         where state = 'paused' and resume_at <= now()",
    )
    .execute(pool)
    .await?;
    Ok(sqlx::query_scalar(
        "select id from drafting_jobs where state = 'writing' order by started_at, id limit 1",
    )
    .fetch_optional(pool)
    .await?)
}
