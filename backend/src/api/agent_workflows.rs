//! Saved routines (docs/AGENT-PLAN.md §45): the owner's routes to list, save, switch and run them, and the worker that
//! starts them when they are due.
//!
//! A step runs as an ordinary owner run in a conversation of its own, so everything the assistant does is already there to
//! open: its steps, its proposals, its cards waiting for the owner's yes. A routine has no way to apply a change: a tool
//! that needs the owner's yes still waits for it, and the step is finished once the card is waiting.

use std::time::Duration;

use std::collections::BTreeMap;

use agent_core::{Effect, Frame, Provenance, RunId, RunState};
use agent_ports::Inbound;
use agent_runtime::capacity::Class;
use agent_runtime::hub::LaunchError;
use agent_workflow::switches::Switches;
use agent_workflow::{
    Advance, Change, CheckResult, Context, Dialog, DocumentFrom, DryRun, Next, Outcome, Progress,
    Recorded, Rehearsal, Step, Trigger, Workflow,
};
use axum::Json;
use axum::Router;
use axum::extract::{Path, State};
use axum::routing::{get, post};
use serde::Serialize;
use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use super::agent::follow_run;
use super::ai::load;
use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::domain::AiFeature;
use crate::infra::agent::assistant::{self, Audience, Opening};
use crate::infra::agent::findings::TookIn;
use crate::infra::agent::quota;
use crate::infra::agent::run_index;
use crate::infra::agent::run_stats;
use crate::infra::agent::threads;
use crate::infra::agent::workflow_checks;
use crate::infra::agent::workflow_starters::{self, Starter};
use crate::infra::agent::workflows::{
    self, Ended, KNOWN_EVENTS, Recordings, Resume, SlotRow, Start, StepRecord, Stored,
};
use crate::infra::ai_usage;
use crate::infra::jobs::JobOutcome;
use crate::infra::notifications::{
    PgNotificationRepository, insert_notification, insert_notification_about,
};

const WORKFLOWS: &str = "/admin/agent/workflows";
const WORKFLOW: &str = "/admin/agent/workflows/{name}";
const PREVIEW: &str = "/admin/agent/workflows/preview";
const DRY_RUN: &str = "/admin/agent/workflows/dry-run";
const ENABLE: &str = "/admin/agent/workflows/{name}/enable";
const DISABLE: &str = "/admin/agent/workflows/{name}/disable";
const RUN: &str = "/admin/agent/workflows/{name}/run";
const RUNS: &str = "/admin/agent/workflows/runs";
const SWITCHES: &str = "/admin/agent/workflows/switches";
const VERSIONS: &str = "/admin/agent/workflows/{name}/versions";
const RESTORE: &str = "/admin/agent/workflows/{name}/versions/{version}/restore";
const DIFF: &str = "/admin/agent/workflows/{name}/diff";
const TOKEN: &str = "/admin/agent/workflows/{name}/token";
/// Where the owner's own tool starts an inbound routine. Outside `/admin`: it has no sign-in, only the routine's token.
const INBOUND: &str = "/agent/workflows/inbound/{name}";

/// The notification kind for what a routine's notify step says.
pub const NOTICE_KIND: &str = "workflow_notice";
/// The notification kind for a dialog a routine filled in and left for the owner.
pub const PREPARED_KIND: &str = "workflow_prepared";
/// The notification kind for a routine that switched itself off.
pub const DISABLED_KIND: &str = "workflow_disabled";

/// How often the worker looks for due slots.
/// How long a step waits for room among the owner's runs before it gives up, and how often it asks.
const ROOM_WAIT: Duration = Duration::from_secs(20);
const ROOM_TRIES: u32 = 4;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(WORKFLOWS, get(list))
        .route(PREVIEW, post(preview))
        .route(DRY_RUN, post(dry_run))
        .route(WORKFLOW, axum::routing::put(save).delete(remove))
        .route(ENABLE, post(enable))
        .route(DISABLE, post(disable))
        .route(RUN, post(run_now))
        .route(RUNS, get(upcoming_runs))
        .route(SWITCHES, get(read_switches).put(write_switches))
        .route(VERSIONS, get(version_list))
        .route(RESTORE, post(restore))
        .route(DIFF, get(compare))
        .route(TOKEN, post(make_token).delete(revoke_token))
        .route(INBOUND, post(inbound))
}

#[derive(Serialize)]
pub struct Item {
    name: String,
    enabled: bool,
    version: i32,
    hash: String,
    workflow: Workflow,
    consecutive_failures: i32,
    disabled_reason: Option<String>,
    /// The next five times a schedule fires, as RFC 3339 text.
    next: Vec<String>,
    recent: Vec<SlotRow>,
    /// For an inbound trigger: whether its address has a token, and when it was last used.
    inbound: Option<InboundInfo>,
}

#[derive(Serialize)]
pub struct InboundInfo {
    has_token: bool,
    #[serde(with = "time::serde::rfc3339::option")]
    last_used_at: Option<OffsetDateTime>,
    /// Where the owner's tool sends it, with `Authorization: Bearer <token>`.
    address: String,
}

#[derive(Serialize)]
pub struct Listed {
    workflows: Vec<Item>,
    /// The events a trigger may listen for.
    events: Vec<&'static str>,
    /// The agents a step may run.
    agents: Vec<String>,
    /// Routines to begin from, for the editor to fill itself with.
    starters: Vec<Starter>,
    /// The owner's pause, quiet hours and background share.
    switches: Switches,
    /// The questions a check step or a state trigger may ask.
    checks: Vec<CheckView>,
}

#[derive(Serialize)]
pub struct CheckView {
    name: &'static str,
    /// The numbers it finds, which a branch or a state trigger may test.
    facts: &'static [&'static str],
    /// The numbers it takes, each with the value used when a step leaves it out.
    args: Vec<ArgView>,
    /// Whether it finds a list of documents a map can walk.
    lists_items: bool,
}

#[derive(Serialize)]
pub struct ArgView {
    name: &'static str,
    default: i64,
}

fn rfc3339(times: Vec<OffsetDateTime>) -> Vec<String> {
    times
        .into_iter()
        .filter_map(|at| {
            at.format(&time::format_description::well_known::Rfc3339)
                .ok()
        })
        .collect()
}

async fn item(pool: &PgPool, stored: Stored) -> Result<Item, ApiError> {
    let now = OffsetDateTime::now_utc();
    let next = if stored.enabled {
        workflows::upcoming(&stored.workflow.trigger, now, 5)
    } else {
        Vec::new()
    };
    let inbound = if matches!(stored.workflow.trigger, Trigger::Inbound) {
        let used = workflows::inbound_token_use(pool, stored.id).await?;
        Some(InboundInfo {
            has_token: used.is_some(),
            last_used_at: used.flatten(),
            address: inbound_address(&stored.workflow.name),
        })
    } else {
        None
    };
    Ok(Item {
        inbound,
        recent: workflows::recent_slots(pool, stored.id, 10).await?,
        name: stored.workflow.name.clone(),
        enabled: stored.enabled,
        version: stored.version,
        hash: stored.hash,
        consecutive_failures: stored.consecutive_failures,
        disabled_reason: stored.disabled_reason,
        next: rfc3339(next),
        workflow: stored.workflow,
    })
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
) -> Result<Json<Listed>, ApiError> {
    let mut items = Vec::new();
    for stored in workflows::list(&pool).await? {
        items.push(item(&pool, stored).await?);
    }
    Ok(Json(Listed {
        workflows: items,
        events: KNOWN_EVENTS.to_vec(),
        agents: state.agent_domains.agent_names(Audience::Admin),
        starters: workflow_starters::starters(),
        switches: workflows::load_switches(&pool).await,
        checks: workflow_checks::CHECKS
            .iter()
            .map(|check| CheckView {
                name: check.name,
                facts: check.facts,
                args: check
                    .args
                    .iter()
                    .map(|(name, default)| ArgView {
                        name,
                        default: *default,
                    })
                    .collect(),
                lists_items: check.lists_items,
            })
            .collect(),
    }))
}

#[derive(Serialize)]
pub struct Previewed {
    problems: Vec<String>,
    /// Where a schedule would fire next, so the picker can show it before anything is saved.
    next: Vec<String>,
    /// What one run would cost, from a dry run; only for a definition with no problems.
    estimate: Option<Estimate>,
}

#[derive(Serialize)]
pub struct Estimate {
    micros: u64,
    /// True when no earlier run of some agent step was recorded, so its cost is a guess.
    assumed: bool,
    over_run_limit: bool,
}

/// Checks a definition and shows when it would fire, without saving it.
pub async fn preview(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    Json(workflow): Json<Workflow>,
) -> Result<Json<Previewed>, ApiError> {
    let known = known_for(&pool, &state).await?;
    let problems = workflow.problems(&known);
    let estimate = if problems.is_empty() {
        let dry = rehearse(&pool, &workflow).await?;
        Some(Estimate {
            micros: dry.expected_micros,
            assumed: dry.assumed,
            over_run_limit: dry.over_run_limit,
        })
    } else {
        None
    };
    Ok(Json(Previewed {
        problems,
        next: rfc3339(workflows::upcoming(
            &workflow.trigger,
            OffsetDateTime::now_utc(),
            5,
        )),
        estimate,
    }))
}

/// What the app can run, with the workflows saved so far, for checking a definition.
async fn known_for(pool: &PgPool, state: &AppState) -> Result<agent_workflow::Known, ApiError> {
    let saved = workflows::list(pool).await?;
    Ok(workflows::known(
        state.agent_domains.agent_names(Audience::Admin),
        workflows::saved_chains(&saved),
    ))
}

fn inbound_address(name: &str) -> String {
    format!("/api/agent/workflows/inbound/{name}")
}

#[derive(serde::Deserialize)]
pub struct Range {
    #[serde(with = "time::serde::rfc3339")]
    from: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    to: OffsetDateTime,
}

#[derive(Serialize)]
pub struct Occurrence {
    name: String,
    #[serde(with = "time::serde::rfc3339")]
    at: OffsetDateTime,
}

/// The longest range the Calendar may ask about, so one request cannot walk a rule for years.
const MAX_RANGE_DAYS: i64 = 400;

/// When the switched-on schedules fire between two moments, for the Calendar's ghost items. Scheduled posts stay the
/// Calendar's own; these only show what the assistant will do.
pub async fn upcoming_runs(
    _user: AuthUser,
    State(pool): State<PgPool>,
    axum::extract::Query(Range { from, to }): axum::extract::Query<Range>,
) -> Result<Json<Vec<Occurrence>>, ApiError> {
    if to <= from || to - from > time::Duration::days(MAX_RANGE_DAYS) {
        return Err(ApiError::BadRequest(format!(
            "ask for a range of up to {MAX_RANGE_DAYS} days"
        )));
    }
    let mut found: Vec<Occurrence> = workflows::list(&pool)
        .await?
        .into_iter()
        .filter(|stored| stored.enabled)
        .flat_map(|stored| {
            workflows::occurrences(&stored.workflow.trigger, from, to)
                .into_iter()
                .map(move |at| Occurrence {
                    name: stored.workflow.name.clone(),
                    at,
                })
        })
        .collect();
    found.sort_by_key(|occurrence| occurrence.at);
    Ok(Json(found))
}

/// The owner's pause, quiet hours and background share.
pub async fn read_switches(_user: AuthUser, State(pool): State<PgPool>) -> Json<Switches> {
    Json(workflows::load_switches(&pool).await)
}

/// Stores the owner's switches after checking them. Takes effect at the next pass of the worker.
pub async fn write_switches(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(switches): Json<Switches>,
) -> Result<Json<Switches>, ApiError> {
    let problems = switches.problems();
    if !problems.is_empty() {
        return Err(ApiError::BadRequest(problems.join("; ")));
    }
    workflows::save_switches(&pool, &switches).await?;
    Ok(Json(switches))
}

#[derive(Serialize)]
pub struct VersionView {
    version: i32,
    hash: String,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
    /// Whether this is the version that runs now.
    current: bool,
    /// What changed from the version before it; empty for the first.
    changes: Vec<Change>,
}

/// The versions a routine has had, newest first, each with what it changed from the one before.
pub async fn version_list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(name): Path<String>,
) -> Result<Json<Vec<VersionView>>, ApiError> {
    let stored = workflows::get(&pool, &name)
        .await?
        .ok_or(ApiError::NotFound)?;
    let rows = workflows::versions(&pool, &name).await?;
    let views = rows
        .iter()
        .enumerate()
        .map(|(position, row)| VersionView {
            version: row.version,
            hash: row.hash.clone(),
            created_at: row.created_at,
            current: row.version == stored.version,
            changes: rows
                .get(position + 1)
                .map(|earlier| agent_workflow::diff(&earlier.workflow, &row.workflow))
                .unwrap_or_default(),
        })
        .collect();
    Ok(Json(views))
}

#[derive(serde::Deserialize)]
pub struct Compared {
    from: i32,
    to: i32,
}

/// What changed between any two versions.
pub async fn compare(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(name): Path<String>,
    axum::extract::Query(Compared { from, to }): axum::extract::Query<Compared>,
) -> Result<Json<Vec<Change>>, ApiError> {
    let rows = workflows::versions(&pool, &name).await?;
    let find = |version: i32| rows.iter().find(|row| row.version == version);
    let (Some(from), Some(to)) = (find(from), find(to)) else {
        return Err(ApiError::NotFound);
    };
    Ok(Json(agent_workflow::diff(&from.workflow, &to.workflow)))
}

/// Brings an earlier version back as a new version: history is only ever added to, so restoring is itself undoable. The
/// routine stays on or off as it was.
pub async fn restore(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    Path((name, version)): Path<(String, i32)>,
) -> Result<Json<Item>, ApiError> {
    let rows = workflows::versions(&pool, &name).await?;
    let earlier = rows
        .into_iter()
        .find(|row| row.version == version)
        .ok_or(ApiError::NotFound)?;
    // The rules or the agents may have changed since it was saved, so it is checked as if it were new.
    let problems = earlier.workflow.problems(&known_for(&pool, &state).await?);
    if !problems.is_empty() {
        return Err(ApiError::BadRequest(format!(
            "version {version} no longer fits: {}",
            problems.join("; ")
        )));
    }
    let stored = workflows::save(&pool, &earlier.workflow).await?;
    Ok(Json(item(&pool, stored).await?))
}

#[derive(Serialize)]
pub struct Token {
    /// Shown once: only its hash is kept.
    token: String,
    address: String,
}

/// Makes (or replaces) the token of an inbound routine.
pub async fn make_token(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(name): Path<String>,
) -> Result<Json<Token>, ApiError> {
    let token = workflows::make_inbound_token(&pool, &name)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(Token {
        token,
        address: inbound_address(&name),
    }))
}

/// Takes an inbound routine's token away.
pub async fn revoke_token(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(name): Path<String>,
) -> Result<(), ApiError> {
    if workflows::revoke_inbound_token(&pool, &name).await? {
        Ok(())
    } else {
        Err(ApiError::NotFound)
    }
}

/// The most a call to an inbound address may carry, in bytes.
const INBOUND_BODY_LIMIT: usize = 8 * 1024;

/// Where the owner's own tool starts an inbound routine: no sign-in, only the routine's token. It answers 404 for every
/// refusal so a guess learns nothing, and 429 past the hourly allowance.
pub async fn inbound(
    State(pool): State<PgPool>,
    Path(name): Path<String>,
    headers: axum::http::HeaderMap,
    body: axum::body::Bytes,
) -> Result<axum::http::StatusCode, ApiError> {
    let token = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .ok_or(ApiError::NotFound)?;
    if body.len() > INBOUND_BODY_LIMIT {
        return Err(ApiError::BadRequest(format!(
            "the body is at most {INBOUND_BODY_LIMIT} bytes"
        )));
    }
    let content = serde_json::from_slice::<Value>(&body)
        .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(&body).into_owned()));
    let key = headers
        .get("idempotency-key")
        .and_then(|value| value.to_str().ok());
    match workflows::take_inbound(&pool, &name, token, content, key).await? {
        workflows::InboundResult::Accepted => Ok(axum::http::StatusCode::ACCEPTED),
        workflows::InboundResult::Refused => Err(ApiError::NotFound),
        workflows::InboundResult::Limited => Err(ApiError::TooManyRequests {
            retry_after: Duration::from_secs(600),
        }),
    }
}

/// Saves a routine under `name`. A routine is switched off until the owner turns it on.
pub async fn save(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    Path(name): Path<String>,
    Json(workflow): Json<Workflow>,
) -> Result<Json<Item>, ApiError> {
    if workflow.name != name {
        return Err(ApiError::BadRequest(
            "the name in the address and in the workflow differ".into(),
        ));
    }
    let known = known_for(&pool, &state).await?;
    let problems = workflow.problems(&known);
    if !problems.is_empty() {
        return Err(ApiError::BadRequest(problems.join("; ")));
    }
    let stored = workflows::save(&pool, &workflow).await?;
    Ok(Json(item(&pool, stored).await?))
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(name): Path<String>,
) -> Result<(), ApiError> {
    if workflows::delete(&pool, &name).await? {
        Ok(())
    } else {
        Err(ApiError::NotFound)
    }
}

pub async fn enable(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(name): Path<String>,
) -> Result<Json<Item>, ApiError> {
    switch(&pool, &name, true).await
}

pub async fn disable(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(name): Path<String>,
) -> Result<Json<Item>, ApiError> {
    switch(&pool, &name, false).await
}

async fn switch(pool: &PgPool, name: &str, on: bool) -> Result<Json<Item>, ApiError> {
    if !workflows::set_enabled(pool, name, on).await? {
        return Err(ApiError::NotFound);
    }
    let stored = workflows::get(pool, name)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(item(pool, stored).await?))
}

/// Starts a routine now, whether or not it is switched on: Run is always there (plan §45, Triggers).
pub async fn run_now(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    Path(name): Path<String>,
) -> Result<Json<Item>, ApiError> {
    let stored = workflows::get(&pool, &name)
        .await?
        .ok_or(ApiError::NotFound)?;
    workflows::make_manual_slot(&pool, &stored).await?;
    tick(&state).await?;
    Ok(Json(item(&pool, stored).await?))
}

/// Closes the runs a restart cut off, once, before the worker's first look.
pub(crate) async fn close_interrupted(pool: &PgPool) {
    match workflows::close_interrupted(pool).await {
        Ok(0) => {}
        Ok(closed) => tracing::info!(closed, "closed workflow runs a restart cut off"),
        Err(error) => tracing::warn!(%error, "workflow runs a restart cut off could not be closed"),
    }
}

/// Makes the slots that came due, decides what happens to each, wakes the runs whose timer has passed and runs the ones
/// that start.
pub(crate) async fn tick(state: &AppState) -> JobOutcome {
    let now = OffsetDateTime::now_utc();
    workflows::make_schedule_slots(&state.run_pool.0, now).await?;
    // The slots there are run whatever becomes of these: their failures are told at the end.
    let idle = workflows::make_idle_slots(&state.run_pool.0, now).await;
    let watched = workflows::make_state_slots(&state.run_pool.0, now).await;
    let claimed = workflows::claim(&state.run_pool.0, now).await?;
    for run in claimed.cancel {
        // A run that has already ended has nothing to stop.
        let _ = state.agent_hub.deliver(RunId(run), Inbound::Cancel);
    }
    let mut starts = claimed.start;
    let woken = workflows::wake_due(&state.run_pool.0, now).await;
    if let Ok(woken) = &woken {
        starts.extend(woken.iter().cloned());
    }
    let started = starts.len();
    for start in starts {
        tokio::spawn(execute(state.clone(), start));
    }
    idle?;
    watched?;
    woken?;
    Ok(match started {
        0 => String::new(),
        _ => format!("{started} started"),
    })
}

/// What a run last said.
struct Said {
    text: String,
    /// Whether it may repeat text people outside wrote.
    outside_text: bool,
}

/// How a run came out of its steps.
enum Run {
    /// Every step is done. `result` is what the last step said, for a routine that follows this one.
    Finished { note: String, result: Said },
    /// It is asleep in a `wait` step (or was stopped meanwhile): the slot is not finished.
    Parked,
}

async fn execute(state: AppState, start: Start) {
    let (ended, result) = match run_steps(&state, &start).await {
        Ok(Run::Parked) => return,
        Ok(Run::Finished { note, result }) => (Ended::Done(note), Some(result)),
        Err(why) => (Ended::Failed(why), None),
    };
    match workflows::finish(&state.run_pool.0, &start.stored, start.slot, ended).await {
        Ok(Some(reason)) => tell_disabled(&state, &start.stored, &reason).await,
        Ok(None) => {}
        Err(error) => tracing::error!(%error, "a workflow run could not be closed"),
    }
    if let Some(result) = result {
        let depth = start
            .event
            .as_ref()
            .and_then(|event| event.get("depth"))
            .and_then(Value::as_u64)
            .unwrap_or(0);
        if let Err(error) = workflows::make_chained_slots(
            &state.run_pool.0,
            &start.stored,
            start.slot,
            depth,
            &result.text,
            result.outside_text,
        )
        .await
        {
            tracing::warn!(%error, "the routines that follow a finished routine could not be started");
        }
    }
}

async fn tell_disabled(state: &AppState, stored: &Stored, reason: &str) {
    let told = insert_notification(
        &PgNotificationRepository::new(state.run_pool.0.clone()),
        &state.notifications,
        DISABLED_KIND,
        &format!("{} was switched off", stored.workflow.name),
        reason,
        Some("/admin/settings/workflows"),
        None,
    )
    .await;
    if let Err(error) = told {
        tracing::warn!(%error, "a workflow's switch-off could not be announced");
    }
}

/// What one agent step came to.
struct Ran {
    answer: String,
    cost_micros: u64,
    /// Whether the run held text people outside wrote, which its answer may repeat.
    outside_text: bool,
}

/// Why a step failed, and whether a second try may mend it.
struct Failure {
    transient: bool,
    message: String,
}

impl Failure {
    fn transient(message: impl Into<String>) -> Self {
        Self {
            transient: true,
            message: message.into(),
        }
    }
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        Self {
            transient: false,
            message,
        }
    }
}

/// What one atom came to, before the reducer sees it.
enum Done {
    Answer(Ran),
    Check(CheckResult),
    Plain,
}

async fn owner_id(pool: &PgPool) -> Result<Uuid, String> {
    sqlx::query_scalar("select id from users order by username limit 1")
        .fetch_optional(pool)
        .await
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "there is no owner account to run as".to_owned())
}

/// Follows the workflow with the reducer until it finishes, sleeps or fails. The error is a sentence for the owner.
async fn run_steps(state: &AppState, start: &Start) -> Result<Run, String> {
    let pool = &state.run_pool.0;
    let workflow = &start.stored.workflow;
    if start.resume.is_none()
        && let Some(limit) = workflow.limits.cost_micros_per_month
    {
        let spent = workflows::month_cost(pool, start.stored.id)
            .await
            .map_err(|e| e.to_string())?;
        if spent >= limit {
            return Err("this month's spending limit for the workflow is used up".to_owned());
        }
    }
    let owner = owner_id(pool).await?;
    let (mut progress, thread, mut spent, mut waiting, mut outside_text) = match &start.resume {
        Some(resume) => (
            resume.progress.clone(),
            resume.thread,
            resume.spent,
            resume.waiting,
            resume.outside_text,
        ),
        None => {
            let thread =
                threads::create(&state.run_stores, &format!("Workflow: {}", workflow.name))
                    .await
                    .map_err(|error| error.to_string())?;
            let outside_text = start
                .event
                .as_ref()
                .is_some_and(workflows::event_holds_outside_text);
            (Progress::default(), thread, 0, false, outside_text)
        }
    };
    let context = Context {
        workflow: workflow.name.clone(),
        trigger: describe_trigger(&workflow.trigger, start.event.as_ref()),
        when: start
            .due_at
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap_or_default(),
        event: start.event.as_ref().map(Value::to_string),
    };
    loop {
        let atom = match workflow.next(&mut progress).map_err(|f| f.to_string())? {
            Next::Finished => break,
            Next::Decided { id, taken } => {
                let detail = if taken {
                    "took the first way"
                } else {
                    "took the other way"
                };
                record(pool, start.slot, id, "branch", "decided", detail, None, 0).await?;
                continue;
            }
            Next::Run(atom) => atom,
        };
        if let Step::Wait { id, minutes } = atom.step {
            workflow
                .advance(&mut progress, Outcome::Done)
                .map_err(|f| f.to_string())?;
            let wake_at = OffsetDateTime::now_utc() + time::Duration::minutes(i64::from(*minutes));
            let resume = Resume {
                progress,
                thread,
                spent,
                waiting,
                outside_text,
            };
            workflows::sleep(pool, start.slot, wake_at, &resume)
                .await
                .map_err(|e| e.to_string())?;
            record(
                pool,
                start.slot,
                id,
                "wait",
                "ok",
                &format!("asleep for {minutes} minutes"),
                None,
                0,
            )
            .await?;
            return Ok(Run::Parked);
        }
        let step = atom.step;
        let item = atom.item.clone();
        let attempted = run_atom(
            state,
            start,
            thread,
            owner,
            &context,
            &progress,
            &atom,
            spent,
            outside_text,
        )
        .await;
        let (outcome, cost, answer, detail) = match attempted {
            Ok(Done::Answer(ran)) => {
                spent += ran.cost_micros;
                workflows::add_cost(pool, start.slot, ran.cost_micros)
                    .await
                    .map_err(|e| e.to_string())?;
                waiting |= ran.answer.is_empty();
                outside_text |= ran.outside_text;
                let kept = ran.answer.clone();
                (
                    Outcome::Answered(ran.answer),
                    ran.cost_micros,
                    Some(kept),
                    String::new(),
                )
            }
            Ok(Done::Check(result)) => {
                let detail = result.summary.clone();
                (Outcome::Checked(result), 0, None, detail)
            }
            Ok(Done::Plain) => (Outcome::Done, 0, None, String::new()),
            Err(failure) => (
                Outcome::Failed {
                    transient: failure.transient,
                    message: failure.message.clone(),
                },
                0,
                None,
                failure.message,
            ),
        };
        let outcome_word = if matches!(outcome, Outcome::Failed { .. }) {
            "failed"
        } else {
            "ok"
        };
        let detail = match &item {
            Some(item) if detail.is_empty() => item.clone(),
            _ => detail,
        };
        record(
            pool,
            start.slot,
            step.id(),
            step.kind(),
            outcome_word,
            &detail,
            answer.as_deref(),
            cost,
        )
        .await?;
        match workflow
            .advance(&mut progress, outcome)
            .map_err(|f| f.to_string())?
        {
            Advance::Continue => {}
            Advance::Retry { after_seconds } => {
                tokio::time::sleep(Duration::from_secs(u64::from(after_seconds))).await;
            }
            Advance::Failed(message) => return Err(message),
        }
    }
    Ok(Run::Finished {
        note: if waiting {
            "left a change waiting for your yes".to_owned()
        } else {
            String::new()
        },
        result: Said {
            text: progress.previous,
            outside_text,
        },
    })
}

#[allow(clippy::too_many_arguments)]
async fn record(
    pool: &PgPool,
    slot: Uuid,
    step_id: &str,
    kind: &str,
    outcome: &str,
    detail: &str,
    answer: Option<&str>,
    cost_micros: u64,
) -> Result<(), String> {
    workflows::record_step(
        pool,
        StepRecord {
            slot,
            step_id,
            kind,
            outcome,
            detail,
            answer,
            cost_micros,
        },
    )
    .await
    .map_err(|error| error.to_string())
}

/// Does the one thing an atom asks.
#[allow(clippy::too_many_arguments)]
async fn run_atom(
    state: &AppState,
    start: &Start,
    thread: Uuid,
    owner: Uuid,
    context: &Context,
    progress: &Progress,
    atom: &agent_workflow::Atom<'_>,
    spent: u64,
    outside_text: bool,
) -> Result<Done, Failure> {
    let pool = &state.run_pool.0;
    let item = atom.item.as_deref();
    match atom.step {
        Step::Agent { agent, prompt, .. } => {
            let cap = start
                .stored
                .workflow
                .limits
                .cost_micros_per_run
                .map(|limit| limit.saturating_sub(spent));
            if cap == Some(0) {
                return Err("this run's spending limit was used up before the next step"
                    .to_owned()
                    .into());
            }
            let prompt = context.fill(prompt, &progress.previous, item);
            let prompt = Prompt {
                text: &prompt,
                outside_text,
            };
            run_agent(state, start, thread, owner, agent.as_deref(), prompt, cap)
                .await
                .map(Done::Answer)
        }
        Step::Check { check, args, .. } => workflow_checks::run(pool, check, args)
            .await
            .map(Done::Check)
            .map_err(|error| error.to_string().into()),
        Step::Notify {
            title, body, href, ..
        } => {
            insert_notification_about(
                &PgNotificationRepository::new(pool.clone()),
                &state.notifications,
                thread,
                NOTICE_KIND,
                &context.fill(title, &progress.previous, item),
                &context.fill(body, &progress.previous, item),
                href.as_deref().or(Some("/admin/assistant")),
                None,
            )
            .await
            .map_err(|error| error.to_string())?;
            Ok(Done::Plain)
        }
        Step::Prepare {
            dialog, document, ..
        } => {
            let slug = document_slug(document, start, progress, item)?;
            prepare_dialog(state, *dialog, &slug).await?;
            Ok(Done::Plain)
        }
        // The reducer hands out single actions only, and a wait is parked before it gets here.
        Step::Wait { .. } | Step::Branch { .. } | Step::Map { .. } | Step::Retry { .. } => {
            Err("a step that is not a single action reached the runner"
                .to_owned()
                .into())
        }
    }
}

/// The address of the document a prepare step is about.
fn document_slug(
    document: &DocumentFrom,
    start: &Start,
    progress: &Progress,
    item: Option<&str>,
) -> Result<String, String> {
    let found = match document {
        DocumentFrom::Event => start.event.as_ref().and_then(|event| {
            event
                .pointer("/payload/slug")
                .or_else(|| event.get("slug"))
                .and_then(Value::as_str)
                .map(str::to_owned)
        }),
        DocumentFrom::Check { check } => progress
            .items
            .get(check)
            .and_then(|items| items.first())
            .cloned(),
        DocumentFrom::Item => item.map(str::to_owned),
    };
    found.ok_or_else(|| "there was no document to prepare the dialog for".to_owned())
}

/// Leaves the owner a notice that opens the document with the dialog filled in. It presses nothing: scheduling or
/// publishing is the owner's click in the editor.
async fn prepare_dialog(state: &AppState, dialog: Dialog, slug: &str) -> Result<(), String> {
    let found: Option<(String, String)> =
        sqlx::query_as("select title, status from documents where slug = $1")
            .bind(slug)
            .fetch_optional(&state.run_pool.0)
            .await
            .map_err(|error| error.to_string())?;
    let Some((title, status)) = found else {
        return Err(format!("there is no document `{slug}` to prepare"));
    };
    if status == "published" {
        return Err(format!("`{title}` is already published"));
    }
    let (word, param) = match dialog {
        Dialog::Schedule => ("schedule", "schedule"),
        Dialog::Publish => ("publish", "publish"),
    };
    insert_notification(
        &PgNotificationRepository::new(state.run_pool.0.clone()),
        &state.notifications,
        PREPARED_KIND,
        &format!("Ready to {word}: {title}"),
        &format!("The {word} dialog is filled in and waiting. Nothing happens until you press its button."),
        Some(&format!("/admin/edit/{slug}?prepare={param}")),
        Some(slug),
    )
    .await
    .map_err(|error| error.to_string())?;
    Ok(())
}

fn describe_trigger(trigger: &Trigger, event: Option<&Value>) -> String {
    match trigger {
        Trigger::Manual => "you pressed Run".to_owned(),
        Trigger::Schedule { rule, zone } => format!("the schedule `{rule}` ({zone})"),
        Trigger::Event { .. } => event
            .and_then(|event| event.get("kind"))
            .and_then(Value::as_str)
            .map_or_else(|| "an event".to_owned(), |kind| format!("the event {kind}")),
        Trigger::Idle { days } => format!("a draft going quiet for {days} days"),
        Trigger::State { check, .. } => format!("the check {check} crossing its line"),
        Trigger::Chained { after } => format!("{after} finishing"),
        Trigger::Inbound => "a call from your own tool".to_owned(),
    }
}

/// Runs the checks a workflow holds for real (they only read) and follows it against what earlier runs recorded.
async fn rehearse(pool: &PgPool, workflow: &Workflow) -> Result<DryRun, ApiError> {
    let recordings = match workflows::get(pool, &workflow.name).await? {
        Some(stored) => workflows::recordings(pool, stored.id).await?,
        None => Recordings::default(),
    };
    let mut checks = BTreeMap::new();
    for step in workflow.all_steps() {
        if let Step::Check { check, args, .. } = step {
            let result = workflow_checks::run(pool, check, args).await?;
            checks.insert(Tape::key(check, args), result);
        }
    }
    let context = Context {
        workflow: workflow.name.clone(),
        trigger: describe_trigger(&workflow.trigger, None),
        when: "(the time it is due)".to_owned(),
        event: workflow
            .trigger
            .has_event()
            .then(|| "(the details of what started it)".to_owned()),
    };
    Ok(workflow.dry_run(&context, &Tape { recordings, checks }))
}

/// What earlier runs recorded, and what the checks find now.
struct Tape {
    recordings: Recordings,
    checks: BTreeMap<String, CheckResult>,
}

impl Tape {
    fn key(check: &str, args: &BTreeMap<String, i64>) -> String {
        format!("{check}:{args:?}")
    }
}

impl Rehearsal for Tape {
    fn agent(&self, step_id: &str) -> Option<Recorded> {
        let micros = *self.recordings.micros.get(step_id)?;
        Some(Recorded {
            answer: self
                .recordings
                .answers
                .get(step_id)
                .cloned()
                .unwrap_or_default(),
            micros,
        })
    }

    fn check(&self, check: &str, args: &BTreeMap<String, i64>) -> CheckResult {
        self.checks
            .get(&Tape::key(check, args))
            .cloned()
            .unwrap_or_default()
    }
}

/// Follows a definition without running it: which steps would run, with what, what it would cost, which branch it takes.
/// Costs nothing and changes nothing.
pub async fn dry_run(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    Json(workflow): Json<Workflow>,
) -> Result<Json<DryRun>, ApiError> {
    let problems = workflow.problems(&known_for(&pool, &state).await?);
    if !problems.is_empty() {
        return Err(ApiError::BadRequest(problems.join("; ")));
    }
    Ok(Json(rehearse(&pool, &workflow).await?))
}

/// What an agent step is asked: the routine's own words, filled in with what set it off and what the last step said.
#[derive(Clone, Copy)]
struct Prompt<'a> {
    text: &'a str,
    /// Whether what was filled in may be text people outside wrote.
    outside_text: bool,
}

async fn run_agent(
    state: &AppState,
    start: &Start,
    thread: Uuid,
    owner: Uuid,
    agent: Option<&str>,
    prompt: Prompt<'_>,
    cost_cap: Option<u64>,
) -> Result<Ran, Failure> {
    let pool = &state.run_pool.0;
    ai_usage::admit(pool, AiFeature::Agent)
        .await
        .map_err(|error| error.to_string())?;
    let settings = load(pool)
        .await
        .map_err(|_| "the AI settings could not be read".to_owned())?;
    let token = super::auth::encode_jwt(owner)
        .map_err(|_| "the owner's session could not be made".to_owned())?;
    let domains = &state.agent_domains;
    let cardless = ai_usage::load_features(pool).await.settings_without_card;
    let roster = domains
        .owner_roster(pool, domains.owner_port(token), agent, cardless)
        .map_err(|error| error.to_string())?;
    quota::admit_start(pool, Audience::Admin, &roster.quota)
        .await
        .map_err(|error| error.to_string())?;
    let run = RunId(Uuid::now_v7());
    let mut assistant = assistant::assemble(
        pool,
        &settings,
        Audience::Admin,
        roster,
        Class::Background,
        domains.governor(),
        super::agent::call_of(pool, Class::Background).in_run(run.0),
    )
    .await
    .map_err(|_| "the assistant could not be set up".to_owned())?;
    if let Some(cap) = cost_cap {
        let limits = &mut assistant.config.limits;
        limits.max_cost_micros = limits.max_cost_micros.min(cap);
    }
    run_index::register(pool, run.0, run_index::Audience::Admin, Some(owner), agent)
        .await
        .map_err(|error| error.to_string())?;
    threads::begin_turn(&state.run_stores, thread, run.0, prompt.text)
        .await
        .map_err(|error| error.to_string())?;
    workflows::attach(pool, start.slot, thread, run.0)
        .await
        .map_err(|error| error.to_string())?;
    let mut tries = 0;
    let launched = loop {
        let launched = state.agent_hub.launch(
            assistant.class,
            assistant.runtime.clone(),
            run,
            assistant.opening(Opening {
                asker: Some(if prompt.outside_text {
                    Provenance::Outside
                } else {
                    Provenance::Owner
                }),
                prompt: prompt.text,
                ..Opening::default()
            }),
            assistant.config.clone(),
            |fault| tracing::error!(error = %fault, "a workflow run could not be driven"),
        );
        match launched {
            Ok(watch) => break Ok(watch),
            // The owner's own questions come first (a routine is background work and may not take the last slot): wait for room a few times, then give up and say so.
            Err(LaunchError::Refused { .. }) if tries < ROOM_TRIES => {
                tries += 1;
                tokio::time::sleep(ROOM_WAIT).await;
            }
            Err(LaunchError::Refused { .. }) => {
                break Err(Failure::transient("the assistant was busy with other runs"));
            }
            Err(LaunchError::Draining) => {
                break Err("the server was restarting".to_owned().into());
            }
            Err(LaunchError::Duplicate) => {
                break Err("the run could not be started".to_owned().into());
            }
        }
    };
    let mut watch = match launched {
        Ok(watch) => watch,
        Err(failure) => {
            run_index::finish(pool, run.0, "interrupted", None)
                .await
                .map_err(|error| error.to_string())?;
            threads::end_turn(
                &state.run_stores,
                run.0,
                "",
                threads::Ending::Stopped,
                &TookIn::default(),
            )
            .await
            .map_err(|error| error.to_string())?;
            return Err(failure);
        }
    };
    follow_run(&state.agent_hub, pool, &state.run_stores, run);
    let mut answer = String::new();
    while let Some(frame) = watch.next().await {
        match frame {
            Frame::Text { text } => answer.push_str(&text),
            // A card is waiting for the owner: the routine did its part, and the run goes on by itself when they answer.
            Frame::Effect {
                effect: Effect::RequestOwner { .. },
            } => {
                return Ok(Ran {
                    answer: String::new(),
                    cost_micros: run_stats::cost_so_far(pool, run.0)
                        .await
                        .map_err(|error| error.to_string())?,
                    // It says nothing yet, and it goes on under its own mark.
                    outside_text: prompt.outside_text,
                });
            }
            // A routine reports what stopped it and runs again on its next day; it does not hold on for budget.
            Frame::Effect {
                effect: Effect::Suspend,
            } => {
                let _ = state.agent_hub.deliver(run, Inbound::Cancel);
                return Err("the monthly AI cap stopped the run".to_owned().into());
            }
            // A failing provider is what a second try may mend; a stop on a limit or by the owner is not.
            Frame::Failed { message } => return Err(Failure::transient(message)),
            Frame::Finished { run: finished } => {
                let cost_micros = finished.usage.cost_micros;
                return match finished.state {
                    RunState::Done => Ok(Ran {
                        answer,
                        cost_micros,
                        outside_text: finished.outside_text,
                    }),
                    RunState::Cancelled => Err("the run was stopped".to_owned().into()),
                    other => Err(format!("the run ended without an answer ({other:?})").into()),
                };
            }
            _ => {}
        }
    }
    Err("the run ended without a result".to_owned().into())
}
