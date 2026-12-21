//! Saved routines (docs/AGENT-PLAN.md §45): the owner's routes to list, save, switch and run them, and the worker that
//! starts them when they are due.
//!
//! A step runs as an ordinary owner run in a conversation of its own, so everything the assistant does is already there to
//! open: its steps, its proposals, its cards waiting for the owner's yes. A routine has no way to apply a change: a tool
//! that needs the owner's yes still waits for it, and the step is finished once the card is waiting.

use std::time::Duration;

use std::collections::BTreeMap;

use agent_core::{Effect, Frame, RunId, RunState};
use agent_ports::Inbound;
use agent_runtime::capacity::Class;
use agent_runtime::hub::LaunchError;
use agent_workflow::{
    Advance, CheckResult, Context, Dialog, DocumentFrom, DryRun, Next, Outcome, Progress, Recorded,
    Rehearsal, Step, Trigger, Workflow,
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
use crate::infra::agent::assistant::{self, Audience};
use crate::infra::agent::quota;
use crate::infra::agent::run_index;
use crate::infra::agent::threads;
use crate::infra::agent::workflow_checks;
use crate::infra::agent::workflow_starters::{self, Starter};
use crate::infra::agent::workflows::{
    self, Ended, KNOWN_EVENTS, Recordings, Resume, SlotRow, Start, StepRecord, Stored,
};
use crate::infra::ai_usage;
use crate::infra::notifications::{PgNotificationRepository, insert_notification};

const WORKFLOWS: &str = "/admin/agent/workflows";
const WORKFLOW: &str = "/admin/agent/workflows/{name}";
const PREVIEW: &str = "/admin/agent/workflows/preview";
const DRY_RUN: &str = "/admin/agent/workflows/dry-run";
const ENABLE: &str = "/admin/agent/workflows/{name}/enable";
const DISABLE: &str = "/admin/agent/workflows/{name}/disable";
const RUN: &str = "/admin/agent/workflows/{name}/run";

/// The notification kind for what a routine's notify step says.
pub const NOTICE_KIND: &str = "workflow_notice";
/// The notification kind for a dialog a routine filled in and left for the owner.
pub const PREPARED_KIND: &str = "workflow_prepared";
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
        .route(DRY_RUN, post(dry_run))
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
    /// Routines to begin from, for the editor to fill itself with.
    starters: Vec<Starter>,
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
        starters: workflow_starters::starters(),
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
    tick(&state).await;
    Ok(Json(item(&pool, stored).await?))
}

/// Starts the worker: makes the slots that came due, decides what happens to each, wakes the runs whose timer has passed
/// and runs the ones that start.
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
    if let Err(error) = workflows::make_idle_slots(&state.pool, now).await {
        tracing::warn!(%error, "idle workflow slots could not be made");
    }
    if let Err(error) = workflows::make_state_slots(&state.pool, now).await {
        tracing::warn!(%error, "state workflow slots could not be made");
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
    let mut starts = claimed.start;
    match workflows::wake_due(&state.pool, now).await {
        Ok(woken) => starts.extend(woken),
        Err(error) => tracing::warn!(%error, "sleeping workflow runs could not be woken"),
    }
    for start in starts {
        tokio::spawn(execute(state.clone(), start));
    }
}

/// How a run came out of its steps.
enum Run {
    /// Every step is done. `result` is what the last step said, for a routine that follows this one.
    Finished { note: String, result: String },
    /// It is asleep in a `wait` step (or was stopped meanwhile): the slot is not finished.
    Parked,
}

async fn execute(state: AppState, start: Start) {
    let (ended, result) = match run_steps(&state, &start).await {
        Ok(Run::Parked) => return,
        Ok(Run::Finished { note, result }) => (Ended::Done(note), Some(result)),
        Err(why) => (Ended::Failed(why), None),
    };
    match workflows::finish(&state.pool, &start.stored, start.slot, ended).await {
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
        if let Err(error) =
            workflows::make_chained_slots(&state.pool, &start.stored, start.slot, depth, &result)
                .await
        {
            tracing::warn!(%error, "the routines that follow a finished routine could not be started");
        }
    }
}

async fn tell_disabled(state: &AppState, stored: &Stored, reason: &str) {
    let told = insert_notification(
        &PgNotificationRepository::new(state.pool.clone()),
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
    let pool = &state.pool;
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
    let (mut progress, thread, mut spent, mut waiting) = match &start.resume {
        Some(resume) => (
            resume.progress.clone(),
            resume.thread,
            resume.spent,
            resume.waiting,
        ),
        None => {
            let thread = threads::create(pool, &format!("Workflow: {}", workflow.name))
                .await
                .map_err(|error| error.to_string())?;
            (Progress::default(), thread, 0, false)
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
            state, start, thread, owner, &context, &progress, &atom, spent,
        )
        .await;
        let (outcome, cost, answer, detail) = match attempted {
            Ok(Done::Answer(ran)) => {
                spent += ran.cost_micros;
                workflows::add_cost(pool, start.slot, ran.cost_micros)
                    .await
                    .map_err(|e| e.to_string())?;
                waiting |= ran.answer.is_empty();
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
        result: progress.previous,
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
) -> Result<Done, Failure> {
    let pool = &state.pool;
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
            run_agent(state, start, thread, owner, agent.as_deref(), &prompt, cap)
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
            insert_notification(
                &PgNotificationRepository::new(pool.clone()),
                &state.notifications,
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
            .fetch_optional(&state.pool)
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
        &PgNotificationRepository::new(state.pool.clone()),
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

async fn run_agent(
    state: &AppState,
    start: &Start,
    thread: Uuid,
    owner: Uuid,
    agent: Option<&str>,
    prompt: &str,
    cost_cap: Option<u64>,
) -> Result<Ran, Failure> {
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
    let mut assistant = assistant::assemble(
        pool,
        &settings,
        Audience::Admin,
        roster,
        Class::Background,
        domains.governor(),
    )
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
            assistant.class,
            assistant.runtime.clone(),
            run,
            assistant.opening(None, None, &[], prompt),
            assistant.config.clone(),
            |fault| tracing::error!(error = %fault, "a workflow run could not be driven"),
        );
        match launched {
            Ok(watch) => break watch,
            // The owner's own questions come first (a routine is background work and may not take the last slot): wait for room a few times, then give up and say so.
            Err(LaunchError::Refused { .. }) if tries < ROOM_TRIES => {
                tries += 1;
                tokio::time::sleep(ROOM_WAIT).await;
            }
            Err(LaunchError::Refused { .. }) => {
                return Err(Failure::transient("the assistant was busy with other runs"));
            }
            Err(LaunchError::Draining) => {
                return Err("the server was restarting".to_owned().into());
            }
            Err(LaunchError::Duplicate) => {
                return Err("the run could not be started".to_owned().into());
            }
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
            // A failing provider is what a second try may mend; a stop on a limit or by the owner is not.
            Frame::Failed { message } => return Err(Failure::transient(message)),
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
                    RunState::Cancelled => Err("the run was stopped".to_owned().into()),
                    RunState::BudgetStopped => {
                        Err("the monthly AI cap stopped the run".to_owned().into())
                    }
                    other => Err(format!("the run ended without an answer ({other:?})").into()),
                };
            }
            _ => {}
        }
    }
    Err("the run ended without a result".to_owned().into())
}
