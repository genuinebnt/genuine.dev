//! The run state machine: a pure reducer, `step(run, event, config) -> (run, effects)` (plan §4).
//!
//! It does no IO. The driver executes the effects and appends every event to the log, so a run is
//! replayable from its events and every transition is unit-testable with plain values.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::event::{Effect, ErrorClass, Event, Nudge, ToolCall, ToolErrorClass, ToolOutcome};
use crate::hash::hash_value;
use crate::ids::{CallId, RoleId, RunId};
use crate::policy::{Decision, DenyReason, Policy, PolicyInput};
use crate::stagnation::{Detector, DetectorConfig, Pattern};
use crate::stop::{
    GIVE_UP_TOOL, Limits, SAME_FAILURE_STOPS_AT, StopReason, Usage, check_limits, give_up_reason,
};
use crate::tool::{Registry, Site};

/// Why a run ended without a final answer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Failure {
    /// A stop rule ended it.
    Stopped {
        /// Which rule.
        reason: StopReason,
    },
    /// The model call failed for good.
    Model {
        /// What kind of failure.
        class: ErrorClass,
    },
}

/// Where a run is in its life.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "state", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum RunState {
    /// Created, not started.
    Queued,
    /// Working: a model call or server tools are in flight.
    Running,
    /// Waiting for the client to answer a tool call.
    AwaitingClientTool,
    /// Waiting for the owner to allow or refuse a call.
    AwaitingOwner,
    /// Paused because the monthly cap refused a call; resumes when it is raised.
    BudgetStopped,
    /// Held by the owner's Pause: what was in flight finishes, nothing new starts, and the clock for the wall-time limit stands
    /// still. Resume releases what was withheld.
    Paused,
    /// Finished with a final answer.
    Done,
    /// Ended without one.
    Failed(Failure),
    /// The owner stopped it.
    Cancelled,
}

impl RunState {
    /// Whether nothing further can happen to the run.
    pub fn is_terminal(&self) -> bool {
        matches!(
            self,
            RunState::Done | RunState::Failed(_) | RunState::Cancelled
        )
    }

    /// A short name for logs and error messages.
    pub fn name(&self) -> &'static str {
        match self {
            RunState::Queued => "queued",
            RunState::Running => "running",
            RunState::AwaitingClientTool => "awaiting_client_tool",
            RunState::AwaitingOwner => "awaiting_owner",
            RunState::BudgetStopped => "budget_stopped",
            RunState::Paused => "paused",
            RunState::Done => "done",
            RunState::Failed(_) => "failed",
            RunState::Cancelled => "cancelled",
        }
    }
}

/// What a pending call is waiting for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Waiting {
    /// The server is running it.
    Server,
    /// The client is running it.
    Client,
    /// The owner has to say yes first.
    Owner,
}

/// A call that has been started but has no result yet.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Pending {
    /// The call.
    pub call: ToolCall,
    /// What it is waiting for.
    pub waiting: Waiting,
}

/// Everything fixed for the life of a run: who it is, what it may do and its limits.
#[derive(Debug, Clone)]
pub struct Config {
    /// The run's role.
    pub role: RoleId,
    /// Per-run limits.
    pub limits: Limits,
    /// The host's policy table.
    pub policy: Policy,
    /// The tools on offer.
    pub registry: Registry,
    /// Stagnation thresholds.
    pub detectors: DetectorConfig,
    /// Whether untrusted content is in the context.
    pub untrusted_context: bool,
}

/// One run, as a value. The log's fold produces it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Run {
    /// Its id.
    pub id: RunId,
    /// Where it is.
    pub state: RunState,
    /// When it started, on the driver's clock.
    pub started_ms: u64,
    /// Model steps finished so far.
    pub steps: u32,
    /// Tokens and money used so far.
    pub usage: Usage,
    /// Calls with no result yet.
    pub pending: BTreeMap<CallId, Pending>,
    /// Whether a model call is outstanding.
    pub awaiting_model: bool,
    /// Tool failures in a row.
    pub consecutive_tool_errors: u32,
    /// The stagnation detectors' memory.
    pub detector: Detector,
    /// Whether the one nudge has been used.
    pub nudged: bool,
    /// A nudge waiting for the next model call.
    pub nudge: Option<Nudge>,
    /// Whether the run holds text that people outside wrote, from its beginning or since a tool result brought it in. From
    /// then on it counts as untrusted.
    #[serde(default)]
    pub outside_text: bool,
    /// What the run would have started while paused, in order; `Resume` hands it out.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub held: Vec<Effect>,
    /// Time the run already stood still (paused, waiting for the owner's answer, or out of budget), which does not count
    /// against the wall-time limit.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub paused_ms: u64,
    /// When the run last began to stand still, while it does.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub paused_at: Option<u64>,
    /// How long the run had worked when it last moved, on the same clock as the wall-time limit; once it is over, how long
    /// it took. 0 in runs recorded before this was kept.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub worked_ms: u64,
    /// Calls made to a model so far, retries and fallbacks included, so a resumed run keeps its count.
    #[serde(default, skip_serializing_if = "is_zero_count")]
    pub wire_attempts: u32,
    /// How often each distinct tool failure has come back, by a hash of the tool and what went wrong.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub failures: BTreeMap<u64, u32>,
}

fn is_zero_count(value: &u32) -> bool {
    *value == 0
}

fn is_zero(value: &u64) -> bool {
    *value == 0
}

/// An event that cannot happen in the run's current state.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum Reject {
    /// The event is not legal in this state.
    #[error("event {event} is not legal while the run is {state}")]
    Illegal {
        /// The state's name.
        state: &'static str,
        /// The event's name.
        event: &'static str,
    },
    /// The event named a call the run is not waiting on.
    #[error("the run is not waiting on call {0:?}")]
    UnknownCall(CallId),
    /// The model finished a step nobody asked for.
    #[error("no model call is outstanding")]
    NotAwaitingModel,
    /// The model reused a call id.
    #[error("call id {0:?} is used twice")]
    DuplicateCall(CallId),
}

/// The new run and what to do about it.
#[derive(Debug, Clone, PartialEq)]
pub struct Step {
    /// The run after the event.
    pub run: Run,
    /// What the driver must do, in order.
    pub effects: Vec<Effect>,
}

impl Run {
    /// A new run, queued.
    pub fn new(id: RunId) -> Self {
        Self {
            id,
            state: RunState::Queued,
            started_ms: 0,
            steps: 0,
            usage: Usage::default(),
            pending: BTreeMap::new(),
            awaiting_model: false,
            consecutive_tool_errors: 0,
            detector: Detector::new(),
            nudged: false,
            nudge: None,
            outside_text: false,
            held: Vec::new(),
            paused_ms: 0,
            paused_at: None,
            worked_ms: 0,
            wire_attempts: 0,
            failures: BTreeMap::new(),
        }
    }

    /// Milliseconds the run has been working, on the driver's clock: time it stood still is not counted.
    pub fn elapsed(&self, now_ms: u64) -> u64 {
        let paused_now = self.paused_at.map_or(0, |at| now_ms.saturating_sub(at));
        now_ms
            .saturating_sub(self.started_ms)
            .saturating_sub(self.paused_ms)
            .saturating_sub(paused_now)
    }

    /// Whether the run stands still: it waits for a person or for the budget, for as long as they take, so its clock stops.
    pub fn stands_still(&self) -> bool {
        matches!(
            self.state,
            RunState::Paused | RunState::AwaitingOwner | RunState::BudgetStopped
        )
    }

    /// Stops or restarts the clock to match the state the run is in now.
    fn keep_clock(&mut self, now_ms: u64) {
        if self.stands_still() {
            self.paused_at.get_or_insert(now_ms);
        } else if let Some(at) = self.paused_at.take() {
            self.paused_ms += now_ms.saturating_sub(at);
        }
        self.worked_ms = self.elapsed(now_ms);
    }

    fn illegal(&self, event: &Event) -> Reject {
        Reject::Illegal {
            state: self.state.name(),
            event: event.kind(),
        }
    }

    /// The state implied by what is pending.
    fn working_state(&self) -> RunState {
        if self.pending.values().any(|p| p.waiting == Waiting::Owner) {
            RunState::AwaitingOwner
        } else if self.pending.values().any(|p| p.waiting == Waiting::Client) {
            RunState::AwaitingClientTool
        } else {
            RunState::Running
        }
    }

    fn stop(&mut self, reason: StopReason) -> Vec<Effect> {
        self.pending.clear();
        self.awaiting_model = false;
        self.state = RunState::Failed(Failure::Stopped {
            reason: reason.clone(),
        });
        vec![Effect::Stop { reason }]
    }

    /// Records a stagnation hit: the first becomes a nudge, the second stops the run.
    fn on_pattern(&mut self, pattern: Pattern) -> Option<Vec<Effect>> {
        if self.nudged {
            return Some(self.stop(StopReason::Stagnation { pattern }));
        }
        self.nudged = true;
        self.nudge = Some(Nudge { pattern });
        None
    }

    fn next_model_call(&mut self, config: &Config, now_ms: u64) -> Vec<Effect> {
        if let Some(reason) = check_limits(
            &config.limits,
            self.steps,
            &self.usage,
            self.elapsed(now_ms),
        ) {
            return self.stop(reason);
        }
        self.state = RunState::Running;
        self.awaiting_model = true;
        vec![Effect::CallModel {
            step: self.steps + 1,
            nudge: self.nudge.take(),
        }]
    }
}

fn cancel(mut run: Run) -> Step {
    if run.state.is_terminal() {
        return Step {
            run,
            effects: Vec::new(),
        };
    }
    run.pending.clear();
    run.awaiting_model = false;
    run.held.clear();
    run.state = RunState::Cancelled;
    Step {
        run,
        effects: vec![Effect::Stop {
            reason: StopReason::Cancelled,
        }],
    }
}

fn finish(run: Run, effects: Vec<Effect>) -> Result<Step, Reject> {
    Ok(Step { run, effects })
}

/// The owner paused: from here the run starts nothing new. A model call or tool already in flight finishes and its
/// result is taken, but the next call and the next tools wait in `held`.
fn pause(mut run: Run, event: &Event) -> Result<Step, Reject> {
    if !matches!(
        run.state,
        RunState::Running | RunState::AwaitingClientTool | RunState::AwaitingOwner
    ) {
        return Err(run.illegal(event));
    }
    run.state = RunState::Paused;
    finish(run, vec![Effect::Hold])
}

/// The owner resumed: what was withheld goes out in the order it was withheld, and the run is in the state its pending
/// calls imply.
fn resume(mut run: Run, event: &Event) -> Result<Step, Reject> {
    if run.state != RunState::Paused {
        return Err(run.illegal(event));
    }
    run.state = run.working_state();
    let mut effects = vec![Effect::Release];
    effects.append(&mut run.held);
    finish(run, effects)
}

/// Lets an event happen to a paused run as it would to a working one, then keeps back what the driver would have started.
/// A run that ends or runs out of budget meanwhile is no longer paused: its own ending wins.
fn step_while_paused(mut run: Run, event: Event, config: &Config) -> Result<Step, Reject> {
    run.state = run.working_state();
    let mut stepped = apply(run, event, config)?;
    let run = &mut stepped.run;
    if run.state.is_terminal() || run.state == RunState::BudgetStopped {
        run.held.clear();
        return Ok(stepped);
    }
    run.held.append(&mut stepped.effects);
    run.state = RunState::Paused;
    Ok(stepped)
}

/// Applies one event to a run. Events that arrive after the run has ended are ignored (they are still in
/// the log), and cancelling is legal in every state.
pub fn step(run: Run, event: Event, config: &Config) -> Result<Step, Reject> {
    let now_ms = event.now_ms();
    let was_over = run.state.is_terminal();
    let mut stepped = transition(run, event, config)?;
    if !was_over {
        stepped.run.keep_clock(now_ms);
    }
    Ok(stepped)
}

fn transition(run: Run, event: Event, config: &Config) -> Result<Step, Reject> {
    if matches!(event, Event::Cancel { .. }) {
        return Ok(cancel(run));
    }
    if run.state.is_terminal() {
        return finish(run, Vec::new());
    }
    match event {
        Event::Pause { .. } => return pause(run, &event),
        Event::Resume { .. } => return resume(run, &event),
        _ if run.state == RunState::Paused => return step_while_paused(run, event, config),
        _ => {}
    }
    apply(run, event, config)
}

fn apply(mut run: Run, event: Event, config: &Config) -> Result<Step, Reject> {
    let now_ms = event.now_ms();
    match event {
        Event::Pause { .. } | Event::Resume { .. } => Err(run.illegal(&event)),
        Event::Cancel { .. } => unreachable_cancel(run),
        Event::OwnerSaid { .. } => {
            if run.state == RunState::Queued {
                return Err(run.illegal(&event));
            }
            finish(run, Vec::new())
        }
        Event::Start { outside_text, .. } => {
            if run.state != RunState::Queued {
                return Err(run.illegal(&event));
            }
            run.started_ms = now_ms;
            run.outside_text = outside_text;
            let effects = run.next_model_call(config, now_ms);
            finish(run, effects)
        }
        Event::ModelFinished {
            ref usage,
            ref calls,
            attempts,
            unmade_change,
            now_ms,
        } => {
            if run.state != RunState::Running {
                return Err(run.illegal(&event));
            }
            if !run.awaiting_model {
                return Err(Reject::NotAwaitingModel);
            }
            let mut seen = std::collections::BTreeSet::new();
            for call in calls {
                if !seen.insert(&call.id) {
                    return Err(Reject::DuplicateCall(call.id.clone()));
                }
            }
            run.awaiting_model = false;
            run.wire_attempts = run.wire_attempts.saturating_add(attempts);
            run.usage = run.usage.plus(*usage);
            run.steps += 1;
            if calls.is_empty() {
                // Asked once: a second answer without the change stands, as the model may have meant an earlier turn. With
                // nothing left to spend on another call the answer stands too.
                let can_ask_again = !run.nudged
                    && check_limits(&config.limits, run.steps, &run.usage, run.elapsed(now_ms))
                        .is_none();
                if unmade_change && can_ask_again {
                    run.nudged = true;
                    run.nudge = Some(Nudge {
                        pattern: Pattern::UnmadeChange,
                    });
                    let effects = run.next_model_call(config, now_ms);
                    return finish(run, effects);
                }
                run.state = RunState::Done;
                return finish(run, vec![Effect::Finish]);
            }
            // A limit passed by this step does not stop the run here: what the model already wrote is paid for, and a finished
            // drawing would be thrown away. The calls run, and `next_model_call` stops the run before anything more is spent.
            if let Some(give_up) = calls.iter().find(|call| call.tool.as_str() == GIVE_UP_TOOL) {
                // Any other calls in the same answer are dropped: the model has said it is done.
                let reason = give_up_reason(&give_up.args);
                let effects = run.stop(StopReason::GaveUp { reason });
                return finish(run, effects);
            }
            if let Some(pattern) = run
                .detector
                .observe_step(&config.detectors, usage.output_tokens)
                && let Some(effects) = run.on_pattern(pattern)
            {
                return finish(run, effects);
            }
            let mut effects = Vec::new();
            for call in calls {
                if let Some(pattern) =
                    run.detector
                        .observe_call(&config.detectors, &call.tool, call.args_hash())
                    && let Some(stop) = run.on_pattern(pattern)
                {
                    return finish(run, stop);
                }
                let descriptor = config.registry.get(&call.tool);
                let decision = config.policy.authorize(&PolicyInput {
                    role: &config.role,
                    tool: descriptor,
                    untrusted_context: config.untrusted_context || run.outside_text,
                    budget_left: true,
                    run_active: true,
                });
                match (decision, descriptor) {
                    (Decision::Allow, Some(tool)) => {
                        let waiting = if tool.site == Site::Client {
                            Waiting::Client
                        } else {
                            Waiting::Server
                        };
                        run.pending.insert(
                            call.id.clone(),
                            Pending {
                                call: call.clone(),
                                waiting,
                            },
                        );
                        effects.push(Effect::RunTool {
                            call: call.clone(),
                            site: tool.site,
                        });
                    }
                    (Decision::NeedsOwner, Some(_)) => {
                        run.pending.insert(
                            call.id.clone(),
                            Pending {
                                call: call.clone(),
                                waiting: Waiting::Owner,
                            },
                        );
                        effects.push(Effect::RequestOwner { call: call.clone() });
                    }
                    (Decision::Deny(reason), _) => effects.push(Effect::ReportDenied {
                        call: call.clone(),
                        reason,
                    }),
                    // Allow or NeedsOwner for an unregistered tool cannot come from `authorize`, which
                    // denies unknown tools first; treat it the same way rather than panic.
                    (_, None) => {
                        effects.push(Effect::ReportDenied {
                            call: call.clone(),
                            reason: DenyReason::UnknownTool,
                        });
                    }
                }
            }
            if run.pending.is_empty() {
                effects.extend(run.next_model_call(config, now_ms));
            } else {
                run.state = run.working_state();
            }
            finish(run, effects)
        }
        Event::ModelFailed {
            class, attempts, ..
        } => {
            if !run.awaiting_model {
                return Err(Reject::NotAwaitingModel);
            }
            run.awaiting_model = false;
            run.wire_attempts = run.wire_attempts.saturating_add(attempts);
            run.state = RunState::Failed(Failure::Model { class });
            finish(run, vec![Effect::Fail { class }])
        }
        Event::AdmitDenied { .. } => {
            if !run.awaiting_model {
                return Err(Reject::NotAwaitingModel);
            }
            run.awaiting_model = false;
            run.state = RunState::BudgetStopped;
            finish(run, vec![Effect::Suspend])
        }
        Event::BudgetRaised { .. } => {
            if run.state != RunState::BudgetStopped {
                return Err(run.illegal(&event));
            }
            let mut effects = vec![Effect::Release];
            effects.extend(run.next_model_call(config, now_ms));
            finish(run, effects)
        }
        Event::ToolResult {
            ref call,
            ref outcome,
            ..
        } => {
            match run.pending.get(call) {
                Some(pending) if pending.waiting != Waiting::Owner => {}
                // The tool checked its arguments before the owner was asked, and they cannot work: the model hears
                // that, and the owner never sees a card for it.
                Some(_)
                    if matches!(
                        outcome,
                        ToolOutcome::Err {
                            class: ToolErrorClass::InvalidInput,
                            ..
                        }
                    ) => {}
                _ => return Err(Reject::UnknownCall(call.clone())),
            }
            let tool = run.pending.remove(call).map(|pending| pending.call.tool);
            match outcome {
                ToolOutcome::Ok {
                    result_hash,
                    new_artifact,
                    proposal_range,
                    outside_text,
                    spent,
                } => {
                    run.consecutive_tool_errors = 0;
                    run.outside_text |= *outside_text;
                    // Counted before the next model call's limit check, so a tool that spends the rest of the budget
                    // ends the run there.
                    run.usage = run.usage.plus(*spent);
                    if let Some(pattern) = run.detector.observe_result(
                        &config.detectors,
                        *result_hash,
                        *new_artifact,
                        *proposal_range,
                    ) && let Some(effects) = run.on_pattern(pattern)
                    {
                        return finish(run, effects);
                    }
                }
                ToolOutcome::Err { class, failure } => {
                    run.consecutive_tool_errors += 1;
                    if let Some(tool) = tool
                        && *failure != 0
                    {
                        let same = hash_value(&json!([tool.as_str(), class, failure]));
                        let seen = run.failures.entry(same).or_default();
                        *seen += 1;
                        if *seen >= SAME_FAILURE_STOPS_AT {
                            let effects = run.stop(StopReason::RepeatedFailure {
                                tool: tool.as_str().to_owned(),
                            });
                            return finish(run, effects);
                        }
                    }
                    if run.consecutive_tool_errors >= config.limits.max_consecutive_tool_errors {
                        let effects = run.stop(StopReason::ConsecutiveToolErrors);
                        return finish(run, effects);
                    }
                }
            }
            if run.pending.is_empty() {
                let effects = run.next_model_call(config, now_ms);
                finish(run, effects)
            } else {
                run.state = run.working_state();
                finish(run, Vec::new())
            }
        }
        Event::OwnerDecision {
            ref call,
            approve,
            ref edited,
            ..
        } => {
            let Some(mut pending) = run
                .pending
                .get(call)
                .filter(|p| p.waiting == Waiting::Owner)
                .cloned()
            else {
                return Err(Reject::UnknownCall(call.clone()));
            };
            let mut effects = Vec::new();
            if approve {
                if let Some(args) = edited {
                    pending.call.args = args.clone();
                }
                let site = config
                    .registry
                    .get(&pending.call.tool)
                    .map_or(Site::Server, |tool| tool.site);
                let waiting = if site == Site::Client {
                    Waiting::Client
                } else {
                    Waiting::Server
                };
                run.pending.insert(
                    call.clone(),
                    Pending {
                        call: pending.call.clone(),
                        waiting,
                    },
                );
                effects.push(Effect::RunTool {
                    call: pending.call,
                    site,
                });
            } else {
                run.pending.remove(call);
                effects.push(Effect::ReportDenied {
                    call: pending.call,
                    reason: DenyReason::OwnerDenied,
                });
            }
            if run.pending.is_empty() {
                effects.extend(run.next_model_call(config, now_ms));
            } else {
                run.state = run.working_state();
            }
            finish(run, effects)
        }
        Event::Tick { .. } => {
            if run.state == RunState::Queued || run.state == RunState::BudgetStopped {
                return finish(run, Vec::new());
            }
            if run.elapsed(now_ms) >= config.limits.max_wall_ms {
                let effects = run.stop(StopReason::WallTime);
                return finish(run, effects);
            }
            finish(run, Vec::new())
        }
    }
}

/// `Cancel` is handled before the match; this exists only so the match stays exhaustive without a panic.
fn unreachable_cancel(run: Run) -> Result<Step, Reject> {
    Ok(cancel(run))
}

/// Replays a list of events from a fresh run, returning the final run and every effect in order, or the
/// index of the first event that was refused.
pub fn fold(
    run: Run,
    events: &[Event],
    config: &Config,
) -> Result<(Run, Vec<Effect>), (usize, Reject)> {
    let mut run = run;
    let mut all = Vec::new();
    for (index, event) in events.iter().enumerate() {
        let stepped = step(run, event.clone(), config).map_err(|reject| (index, reject))?;
        run = stepped.run;
        all.extend(stepped.effects);
    }
    Ok((run, all))
}
