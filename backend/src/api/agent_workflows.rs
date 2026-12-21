//! Saved routines (docs/AGENT-PLAN.md §45): the owner's routes to list, save, switch and run them, and the worker that
//! starts them when they are due.
//!
//! A step runs as an ordinary owner run in a conversation of its own, so everything the assistant does is already there to
//! open: its steps, its proposals, its cards waiting for the owner's yes. A routine has no way to apply a change: a tool
//! that needs the owner's yes still waits for it, and the step is finished once the card is waiting.

use std::time::Duration;

use agent_core::{Effect, Frame, RunId, RunState};
use agent_ports::Inbound;
use agent_runtime::hub::LaunchError;
use agent_workflow::{Step, Trigger, Workflow, fill};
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
use crate::infra::agent::assistant::{self, Audience};
use crate::infra::agent::quota;
use crate::infra::agent::run_index;
use crate::infra::agent::threads;
use crate::infra::agent::workflows::{self, Ended, KNOWN_EVENTS, SlotRow, Start, Stored};
use crate::infra::ai_usage;
use crate::infra::notifications::{PgNotificationRepository, insert_notification};

const WORKFLOWS: &str = "/admin/agent/workflows";
const WORKFLOW: &str = "/admin/agent/workflows/{name}";
const PREVIEW: &str = "/admin/agent/workflows/preview";
const ENABLE: &str = "/admin/agent/workflows/{name}/enable";
const DISABLE: &str = "/admin/agent/workflows/{name}/disable";
const RUN: &str = "/admin/agent/workflows/{name}/run";

/// The notification kind for what a routine's notify step says.
pub const NOTICE_KIND: &str = "workflow_notice";
/// The notification kind for a routine that switched itself off.
pub const DISABLED_KIND: &str = "workflow_disabled";

/// How often the worker looks for due slots.
const TICK: Duration = Duration::from_secs(15);
/// How long a step waits for room among the owner's runs before it gives up, and how often it asks.
const ROOM_WAIT: Duration = Duration::from_secs(20);
const ROOM_TRIES: u32 = 4;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(WORKFLOWS, get(list))
        .route(PREVIEW, post(preview))
        .route(WORKFLOW, axum::routing::put(save).delete(remove))
        .route(ENABLE, post(enable))
        .route(DISABLE, post(disable))
        .route(RUN, post(run_now))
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
}

#[derive(Serialize)]
pub struct Listed {
    workflows: Vec<Item>,
    /// The events a trigger may listen for.
    events: Vec<&'static str>,
    /// The agents a step may run.
    agents: Vec<String>,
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
    Ok(Item {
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
    }))
}

#[derive(Serialize)]
pub struct Previewed {
    problems: Vec<String>,
    /// Where a schedule would fire next, so the picker can show it before anything is saved.
    next: Vec<String>,
}

/// Checks a definition and shows when it would fire, without saving it.
pub async fn preview(
    _user: AuthUser,
    State(state): State<AppState>,
    Json(workflow): Json<Workflow>,
) -> Json<Previewed> {
    let known = workflows::known(state.agent_domains.agent_names(Audience::Admin));
    Json(Previewed {
        problems: workflow.problems(&known),
        next: rfc3339(workflows::upcoming(
            &workflow.trigger,
            OffsetDateTime::now_utc(),
            5,
        )),
    })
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
    let known = workflows::known(state.agent_domains.agent_names(Audience::Admin));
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
    tick(&state).await;
    Ok(Json(item(&pool, stored).await?))
}

/// Starts the worker: makes the slots that came due, decides what happens to each and runs the ones that start.
pub fn spawn_worker(state: AppState) {
    tokio::spawn(async move {
        match workflows::close_interrupted(&state.pool).await {
            Ok(0) => {}
            Ok(closed) => tracing::info!(closed, "closed workflow runs a restart cut off"),
            Err(error) => {
                tracing::warn!(%error, "workflow runs a restart cut off could not be closed")
            }
        }
        loop {
            tokio::time::sleep(TICK).await;
            tick(&state).await;
        }
    });
}

async fn tick(state: &AppState) {
    let now = OffsetDateTime::now_utc();
    if let Err(error) = workflows::make_schedule_slots(&state.pool, now).await {
        tracing::warn!(%error, "workflow slots could not be made");
        return;
    }
    let claimed = match workflows::claim(&state.pool, now).await {
        Ok(claimed) => claimed,
        Err(error) => {
            tracing::warn!(%error, "workflow slots could not be claimed");
            return;
        }
    };
    for run in claimed.cancel {
        // A run that has already ended has nothing to stop.
        let _ = state.agent_hub.deliver(RunId(run), Inbound::Cancel);
    }
    for start in claimed.start {
        tokio::spawn(execute(state.clone(), start));
    }
}

async fn execute(state: AppState, start: Start) {
    let ended = match run_steps(&state, &start).await {
        Ok(note) => Ended::Done(note),
        Err(why) => Ended::Failed(why),
    };
    match workflows::finish(&state.pool, &start.stored, start.slot, ended).await {
        Ok(Some(reason)) => tell_disabled(&state, &start.stored, &reason).await,
        Ok(None) => {}
        Err(error) => tracing::error!(%error, "a workflow run could not be closed"),
    }
}

async fn tell_disabled(state: &AppState, stored: &Stored, reason: &str) {
    let told = insert_notification(
        &PgNotificationRepository::new(state.pool.clone()),
        &state.notifications,
        DISABLED_KIND,
        &format!("{} was switched off", stored.workflow.name),
        reason,
        Some("/admin/settings/ai/workflows"),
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
}

async fn owner_id(pool: &PgPool) -> Result<Uuid, String> {
    sqlx::query_scalar("select id from users order by username limit 1")
        .fetch_optional(pool)
        .await
        .map_err(|error| error.to_string())?
        .ok_or_else(|| "there is no owner account to run as".to_owned())
}

/// Runs the steps of one slot in order. The error is a sentence for the owner.
async fn run_steps(state: &AppState, start: &Start) -> Result<String, String> {
    let pool = &state.pool;
    let workflow = &start.stored.workflow;
    if let Some(limit) = workflow.limits.cost_micros_per_month {
        let spent = workflows::month_cost(pool, start.stored.id)
            .await
            .map_err(|e| e.to_string())?;
        if spent >= limit {
            return Err("this month's spending limit for the workflow is used up".to_owned());
        }
    }
    let owner = owner_id(pool).await?;
    let thread = threads::create(pool, &format!("Workflow: {}", workflow.name))
        .await
        .map_err(|error| error.to_string())?;
    let describe = describe_trigger(start);
    let mut previous = String::new();
    let mut spent = 0u64;
    let mut waiting = false;
    for step in &workflow.steps {
        let value = |name: &str| match name {
            "workflow" => Some(workflow.name.clone()),
            "trigger" => Some(describe.clone()),
            "when" => start
                .due_at
                .format(&time::format_description::well_known::Rfc3339)
                .ok(),
            "event" => start.event.as_ref().map(Value::to_string),
            "previous" => Some(previous.clone()),
            _ => None,
        };
        match step {
            Step::Agent { agent, prompt, .. } => {
                let cap = workflow
                    .limits
                    .cost_micros_per_run
                    .map(|limit| limit.saturating_sub(spent));
                if cap == Some(0) {
                    return Err(
                        "this run's spending limit was used up before the next step".to_owned()
                    );
                }
                let ran = run_agent(
                    state,
                    start,
                    thread,
                    owner,
                    agent.as_deref(),
                    &fill(prompt, value),
                    cap,
                )
                .await?;
                spent += ran.cost_micros;
                workflows::add_cost(pool, start.slot, ran.cost_micros)
                    .await
                    .map_err(|e| e.to_string())?;
                waiting |= ran.answer.is_empty();
                previous = ran.answer;
            }
            Step::Notify {
                title, body, href, ..
            } => {
                insert_notification(
                    &PgNotificationRepository::new(pool.clone()),
                    &state.notifications,
                    NOTICE_KIND,
                    &fill(title, value),
                    &fill(body, value),
                    href.as_deref().or(Some("/admin/assistant")),
                    None,
                )
                .await
                .map_err(|error| error.to_string())?;
            }
        }
    }
    Ok(if waiting {
        "left a change waiting for your yes".to_owned()
    } else {
        String::new()
    })
}

fn describe_trigger(start: &Start) -> String {
    match &start.stored.workflow.trigger {
        Trigger::Manual => "you pressed Run".to_owned(),
        Trigger::Schedule { rule, zone } => format!("the schedule `{rule}` ({zone})"),
        Trigger::Event { .. } => start
            .event
            .as_ref()
            .and_then(|event| event.get("kind"))
            .and_then(Value::as_str)
            .map_or_else(|| "an event".to_owned(), |kind| format!("the event {kind}")),
    }
}

async fn run_agent(
    state: &AppState,
    start: &Start,
    thread: Uuid,
    owner: Uuid,
    agent: Option<&str>,
    prompt: &str,
    cost_cap: Option<u64>,
) -> Result<Ran, String> {
    let pool = &state.pool;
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
    let mut assistant = assistant::assemble(pool, &settings, Audience::Admin, roster)
        .await
        .map_err(|_| "the assistant could not be set up".to_owned())?;
    if let Some(cap) = cost_cap {
        let limits = &mut assistant.config.limits;
        limits.max_cost_micros = limits.max_cost_micros.min(cap);
    }
    let run = RunId(Uuid::now_v7());
    run_index::register(pool, run.0, run_index::Audience::Admin, Some(owner), agent)
        .await
        .map_err(|error| error.to_string())?;
    threads::begin_turn(pool, thread, run.0, prompt)
        .await
        .map_err(|error| error.to_string())?;
    workflows::attach(pool, start.slot, thread, run.0)
        .await
        .map_err(|error| error.to_string())?;
    let mut tries = 0;
    let mut watch = loop {
        let launched = state.agent_hub.launch(
            assistant.runtime.clone(),
            run,
            assistant.opening(None, None, &[], prompt),
            assistant.config.clone(),
            |fault| tracing::error!(error = %fault, "a workflow run could not be driven"),
        );
        match launched {
            Ok(watch) => break watch,
            // The owner's own questions come first: wait for room a few times, then give up and say so.
            Err(LaunchError::Busy) if tries < ROOM_TRIES => {
                tries += 1;
                tokio::time::sleep(ROOM_WAIT).await;
            }
            Err(LaunchError::Busy) => {
                return Err("the assistant was busy with other runs".to_owned());
            }
            Err(LaunchError::Draining) => return Err("the server was restarting".to_owned()),
            Err(LaunchError::Duplicate) => return Err("the run could not be started".to_owned()),
        }
    };
    follow_run(&state.agent_hub, pool, run);
    let mut answer = String::new();
    let mut asked_owner = false;
    while let Some(frame) = watch.next().await {
        match frame {
            Frame::Text { text } => answer.push_str(&text),
            Frame::Effect {
                effect: Effect::RequestOwner { .. },
            } => asked_owner = true,
            Frame::Failed { message } => return Err(message),
            Frame::Finished { run: finished } => {
                let cost_micros = finished.usage.cost_micros;
                return match finished.state {
                    RunState::Done => Ok(Ran {
                        answer,
                        cost_micros,
                    }),
                    // A card is waiting for the owner: the routine did its part and the rest is the owner's to allow.
                    RunState::AwaitingOwner | RunState::AwaitingClientTool | RunState::Paused => {
                        Ok(Ran {
                            answer: if asked_owner || answer.is_empty() {
                                String::new()
                            } else {
                                answer
                            },
                            cost_micros,
                        })
                    }
                    RunState::Cancelled => Err("the run was stopped".to_owned()),
                    RunState::BudgetStopped => Err("the monthly AI cap stopped the run".to_owned()),
                    other => Err(format!("the run ended without an answer ({other:?})")),
                };
            }
            _ => {}
        }
    }
    Err("the run ended without a result".to_owned())
}
