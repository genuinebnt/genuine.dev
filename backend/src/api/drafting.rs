//! Drafting from one idea: plan it, say yes, watch it being written and steer it (ADR `drafting-from-an-idea`). Publishing
//! is not here: what a job leaves behind is drafts.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::ai::check_ai_rate_limit;
use crate::api::auth::{AuthUser, encode_jwt};
use crate::api::state::AppState;
use crate::domain::drafting::{Brief, Depth, JobEvent, JobState, MAX_GUIDANCE_CHARS, Make, Plan};
use crate::error::AppError;
use crate::infra::agent::ASSISTANT_RUN_HEADER;
use crate::infra::agent::admin_pack::AdminDispatch;
use crate::infra::agent::domains::AgentDomains;
use crate::infra::agent::style_sheet;
use crate::infra::drafting::planner;
use crate::infra::drafting::store::{self, Job, SectionState};
use crate::infra::drafting::worker::{JOB_KEY, Live, Ports, Worker};

/// Plans asked for in a minute, so a tab stuck asking cannot spend the month.
const PLANS_A_MINUTE: usize = 20;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/admin/drafting/jobs", get(list).post(create))
        .route("/admin/drafting/offers", post(offer))
        .route("/admin/drafting/jobs/{id}", get(read))
        .route("/admin/drafting/jobs/{id}/brief", post(answer))
        .route("/admin/drafting/jobs/{id}/plan", post(replan))
        .route("/admin/drafting/jobs/{id}/start", post(start))
        .route("/admin/drafting/jobs/{id}/pause", post(pause))
        .route("/admin/drafting/jobs/{id}/resume", post(resume))
        .route("/admin/drafting/jobs/{id}/stop", post(stop))
        .route("/admin/drafting/jobs/{id}/notes", post(note))
        .route("/admin/drafting/jobs/{id}/retry", post(retry))
}

struct OwnerPorts(Arc<AgentDomains>);

impl Ports for OwnerPorts {
    fn owner(&self, owner: Uuid) -> Result<Arc<dyn AdminDispatch>, AppError> {
        let token = encode_jwt(owner).map_err(|error| AppError::Ai(error.to_string()))?;
        Ok(self.0.owner_port(token))
    }
}

/// The worker over this server's model, routes and database.
pub fn worker(state: &AppState) -> Worker {
    Worker {
        pool: state.pool.clone(),
        desk: state.drafting.desk.clone(),
        writer: state.drafting.writer.clone(),
        reader: state.drafting.reader.clone(),
        ports: Arc::new(OwnerPorts(state.agent_domains.clone())),
    }
}

#[derive(Serialize)]
pub struct JobSummary {
    id: Uuid,
    run_id: Option<Uuid>,
    idea: String,
    title: String,
    make: Make,
    state: JobState,
    written: usize,
    sections: usize,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
}

impl From<Job> for JobSummary {
    fn from(job: Job) -> Self {
        let (written, sections) = (written(&job), job.sections.len());
        Self {
            id: job.id,
            run_id: job.run,
            idea: job.brief.idea,
            written,
            sections,
            title: job.plan.title,
            make: job.plan.make,
            state: job.state,
            created_at: job.created_at,
        }
    }
}

fn written(job: &Job) -> usize {
    job.sections
        .iter()
        .filter(|section| section.state == SectionState::Done)
        .count()
}

#[derive(Serialize)]
pub struct JobView {
    id: Uuid,
    run_id: Option<Uuid>,
    /// What the owner chose or the assistant guessed; `make` is absent when the plan is left to decide.
    chosen: Option<Make>,
    audience: String,
    audiences: Vec<String>,
    state: JobState,
    pause_reason: Option<String>,
    #[serde(with = "time::serde::rfc3339::option")]
    resume_at: Option<OffsetDateTime>,
    /// How many parts this run writes; `None` for all of them.
    stop_after: Option<i32>,
    title: String,
    make: Make,
    topic: String,
    terms: Vec<String>,
    idea: String,
    depth: Depth,
    words_per_section: u32,
    guidance: Vec<String>,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    started_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    finished_at: Option<OffsetDateTime>,
    parts: Vec<PartView>,
    live: Option<Live>,
}

#[derive(Serialize)]
struct PartView {
    title: String,
    promise: String,
    /// The part's draft, once it has one.
    slug: Option<String>,
    sections: Vec<SectionView>,
}

#[derive(Serialize)]
struct SectionView {
    title: String,
    about: String,
    blocks: Vec<String>,
    state: SectionState,
    words: i32,
    note: Option<String>,
}

fn view(job: Job, live: Option<Live>) -> JobView {
    let Job {
        plan,
        sections,
        mut slugs,
        ..
    } = job;
    slugs.resize(plan.parts.len(), None);
    let parts = (0_i32..)
        .zip(plan.parts)
        .zip(slugs)
        .map(|((number, part), slug)| PartView {
            title: part.title,
            promise: part.promise,
            slug,
            sections: (0_i32..)
                .zip(part.sections)
                .map(|(position, section)| {
                    let row = sections
                        .iter()
                        .find(|row| row.part == number && row.position == position);
                    SectionView {
                        title: section.title,
                        about: section.about,
                        blocks: section.blocks,
                        state: row.map_or(SectionState::Waiting, |row| row.state),
                        words: row.map_or(0, |row| row.words),
                        note: row.and_then(|row| row.note.clone()),
                    }
                })
                .collect(),
        })
        .collect();
    JobView {
        id: job.id,
        run_id: job.run,
        chosen: job.brief.make,
        audience: job.brief.audience,
        audiences: job.brief.audiences,
        state: job.state,
        pause_reason: job.pause_reason,
        resume_at: job.resume_at,
        stop_after: job.stop_after,
        title: plan.title,
        make: plan.make,
        topic: plan.topic,
        terms: plan.terms,
        words_per_section: job.brief.depth.words_per_section(),
        depth: job.brief.depth,
        idea: job.brief.idea,
        guidance: job.guidance,
        created_at: job.created_at,
        started_at: job.started_at,
        finished_at: job.finished_at,
        parts,
        live,
    }
}

async fn found(state: &AppState, id: Uuid) -> Result<Job, ApiError> {
    store::get(&state.pool, id).await?.ok_or(ApiError::NotFound)
}

async fn shown(state: &AppState, id: Uuid) -> Result<Json<JobView>, ApiError> {
    let job = found(state, id).await?;
    Ok(Json(view(job, state.drafting.desk.live(id))))
}

fn planning_allowed(state: &AppState, headers: &HeaderMap) -> Result<(), ApiError> {
    check_ai_rate_limit(
        &state.rate_limiter,
        headers,
        "drafting",
        PLANS_A_MINUTE,
        Duration::from_secs(60),
    )
}

async fn planned(
    state: &AppState,
    brief: &Brief,
    change: Option<(&Plan, &str)>,
) -> Result<Plan, ApiError> {
    let topics = planner::topics(&state.pool).await?;
    let writer = state.drafting.writer.as_ref();
    let style = style_sheet::for_writing(&state.pool).await?;
    let plan = planner::plan(writer, brief, change, &topics, &style).await?;
    let plan = planner::on_a_real_topic(plan, &topics);
    Ok(planner::name_of_its_own(&state.pool, plan).await?)
}

#[derive(Deserialize)]
pub struct Listed {
    /// Comma-separated chat runs: the jobs they offered, instead of the latest ones.
    runs: Option<String>,
}

pub async fn list(
    _user: AuthUser,
    State(state): State<AppState>,
    Query(listed): Query<Listed>,
) -> Result<Json<Vec<JobSummary>>, ApiError> {
    let jobs = match listed.runs {
        Some(runs) => {
            let runs: Vec<Uuid> = runs.split(',').filter_map(|run| run.parse().ok()).collect();
            store::offered_by(&state.pool, &runs).await?
        }
        None => store::recent(&state.pool).await?,
    };
    Ok(Json(jobs.into_iter().map(JobSummary::from).collect()))
}

/// The assistant offers to write a piece: the job waits for the owner's choices, under the chat answer that offered it.
pub async fn offer(
    user: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(brief): Json<Brief>,
) -> Result<(StatusCode, Json<JobView>), ApiError> {
    let brief = brief
        .checked()
        .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    let run = headers
        .get(ASSISTANT_RUN_HEADER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse().ok());
    let id = store::offer(&state.pool, user.user_id, run, &brief).await?;
    Ok((StatusCode::CREATED, shown(&state, id).await?))
}

#[derive(Deserialize)]
pub struct Answers {
    make: Option<Make>,
    #[serde(default)]
    audience: String,
    #[serde(default)]
    depth: Depth,
    #[serde(default)]
    notes: String,
}

/// The owner's choices for an offered job: the plan is made from them.
pub async fn answer(
    _user: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(answers): Json<Answers>,
) -> Result<Json<JobView>, ApiError> {
    let job = found(&state, id).await?;
    if job.state.on(JobEvent::Plan).is_none() {
        return Err(already_started());
    }
    let brief = Brief {
        make: answers.make,
        audience: answers.audience,
        depth: answers.depth,
        notes: answers.notes,
        ..job.brief
    }
    .checked()
    .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    planning_allowed(&state, &headers)?;
    let plan = planned(&state, &brief, None).await?;
    if !store::replace_plan(&state.pool, id, &brief, &plan).await? {
        return Err(already_started());
    }
    shown(&state, id).await
}

pub async fn create(
    user: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(brief): Json<Brief>,
) -> Result<(StatusCode, Json<JobView>), ApiError> {
    let brief = brief
        .checked()
        .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    planning_allowed(&state, &headers)?;
    let plan = planned(&state, &brief, None).await?;
    let id = store::create(&state.pool, user.user_id, &brief, &plan).await?;
    Ok((StatusCode::CREATED, shown(&state, id).await?))
}

pub async fn read(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<JobView>, ApiError> {
    shown(&state, id).await
}

#[derive(Deserialize)]
pub struct Words {
    text: String,
}

impl Words {
    fn checked(&self) -> Result<String, ApiError> {
        let text = self.text.split_whitespace().collect::<Vec<_>>().join(" ");
        match text.chars().count() {
            0 => Err(ApiError::BadRequest("say what to change".to_owned())),
            n if n > MAX_GUIDANCE_CHARS => Err(ApiError::BadRequest(format!(
                "keep it under {MAX_GUIDANCE_CHARS} characters"
            ))),
            _ => Ok(text),
        }
    }
}

fn already_started() -> ApiError {
    ApiError::Conflict(
        "writing has started; say what to change and it applies to what is left".to_owned(),
    )
}

pub async fn replan(
    _user: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(words): Json<Words>,
) -> Result<Json<JobView>, ApiError> {
    let change = words.checked()?;
    let job = found(&state, id).await?;
    if job.state != JobState::Planned {
        return Err(already_started());
    }
    planning_allowed(&state, &headers)?;
    let plan = planned(&state, &job.brief, Some((&job.plan, &change))).await?;
    if !store::replace_plan(&state.pool, id, &job.brief, &plan).await? {
        return Err(already_started());
    }
    shown(&state, id).await
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Parts {
    First,
    All,
}

#[derive(Deserialize)]
pub struct Start {
    parts: Parts,
}

/// Moves `job` as `event` says, or explains that it has moved on since the page was drawn.
async fn moved(state: &AppState, job: &Job, event: JobEvent) -> Result<(), ApiError> {
    let stale = || ApiError::Conflict("this has changed since the page was loaded".to_owned());
    let to = job.state.on(event).ok_or_else(stale)?;
    if !store::move_state(&state.pool, job.id, job.state, to, None).await? {
        return Err(stale());
    }
    Ok(())
}

pub async fn start(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(body): Json<Start>,
) -> Result<Json<JobView>, ApiError> {
    let job = found(&state, id).await?;
    let stop_after = match body.parts {
        Parts::First => Some(1),
        Parts::All => None,
    };
    store::set_stop_after(&state.pool, id, stop_after).await?;
    moved(&state, &job, JobEvent::Start).await?;
    state.jobs.wake(JOB_KEY);
    shown(&state, id).await
}

pub async fn pause(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<JobView>, ApiError> {
    let job = found(&state, id).await?;
    moved(&state, &job, JobEvent::Pause).await?;
    state.drafting.desk.halt(id);
    shown(&state, id).await
}

pub async fn resume(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<JobView>, ApiError> {
    let job = found(&state, id).await?;
    if job.plan.parts.is_empty() {
        return Err(ApiError::Conflict(
            "there is no plan to write yet".to_owned(),
        ));
    }
    // Resumed after the parts it was asked for are done: now it writes the rest.
    if job.next_section().is_none() && job.has_waiting() {
        store::set_stop_after(&state.pool, id, None).await?;
    }
    store::set_waits(&state.pool, id, 0).await?;
    moved(&state, &job, JobEvent::Resume).await?;
    state.jobs.wake(JOB_KEY);
    shown(&state, id).await
}

pub async fn stop(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<JobView>, ApiError> {
    let job = found(&state, id).await?;
    moved(&state, &job, JobEvent::Stop).await?;
    state.drafting.desk.halt(id);
    shown(&state, id).await
}

/// A suggestion for what is not written yet. Before the start it changes the plan instead.
pub async fn note(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(words): Json<Words>,
) -> Result<Json<JobView>, ApiError> {
    let text = words.checked()?;
    found(&state, id).await?;
    store::add_guidance(&state.pool, id, &text).await?;
    shown(&state, id).await
}

/// Writes the sections that failed again.
pub async fn retry(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<JobView>, ApiError> {
    let job = found(&state, id).await?;
    if store::retry_failed(&state.pool, id).await? > 0 {
        // A finished or waiting job takes them up at once; one being written reaches them in turn.
        if job.state != JobState::Writing {
            moved(&state, &job, JobEvent::Retry).await?;
        }
        state.jobs.wake(JOB_KEY);
    }
    shown(&state, id).await
}
