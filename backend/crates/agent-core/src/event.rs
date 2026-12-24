//! The vocabulary of the state machine: events go in, effects come out. Every event is appended to the run
//! log by the driver, so a run can be replayed from its events alone.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::hash::hash_value;
use crate::ids::{CallId, ToolName};
use crate::policy::DenyReason;
use crate::stagnation::Pattern;
use crate::stop::{StopReason, Usage};
use crate::tool::Site;

/// One tool call the model asked for.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ToolCall {
    /// The model's id for this call.
    pub id: CallId,
    /// The tool it wants.
    pub tool: ToolName,
    /// The arguments as the model sent them.
    pub args: Value,
}

impl ToolCall {
    /// A stable hash of the arguments, independent of key order.
    pub fn args_hash(&self) -> u64 {
        hash_value(&self.args)
    }
}

fn is_zero(count: &u32) -> bool {
    *count == 0
}

/// Classes of model failure. The driver retries the transient ones; by the time one reaches the
/// state machine, retrying has been given up on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum ErrorClass {
    /// A network or server error that may pass.
    Transient,
    /// The provider asked us to slow down.
    RateLimited,
    /// The key was missing or refused.
    Auth,
    /// The request did not fit the model's context.
    ContextTooLong,
    /// The model refused the request.
    Refused,
    /// The provider stopped sending before the answer was complete.
    Timeout,
    /// Anything else.
    Unknown,
}

/// Classes of tool failure.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum ToolErrorClass {
    /// The arguments did not match the schema.
    InvalidInput,
    /// The call took too long.
    Timeout,
    /// The tool ran and failed.
    Failed,
    /// The result was too large to keep.
    TooLarge,
    /// The browser or service that should answer was not available.
    Unavailable,
}

/// How a tool call ended.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum ToolOutcome {
    /// The tool returned a result.
    Ok {
        /// Hash of the result, to tell new results from repeated ones.
        result_hash: u64,
        /// Whether the call produced a new artifact.
        new_artifact: bool,
        /// If the call made a proposal, a key for the text range it targeted.
        proposal_range: Option<u64>,
        /// Whether the result carries text people outside wrote, which the run must not trust to steer a change.
        #[serde(default)]
        outside_text: bool,
        /// What the call itself spent (a tool that runs a child run); counted in the run's budget like a model step.
        #[serde(default)]
        spent: Usage,
    },
    /// The tool failed.
    Err {
        /// What kind of failure.
        class: ToolErrorClass,
        /// Hash of what the tool said went wrong, to tell the same failure again from a new one. Zero when unknown, which
        /// is never counted as a repeat.
        #[serde(default)]
        failure: u64,
    },
}

/// Something that happened to a run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Event {
    /// The run begins (the owner's message is already in the log).
    Start {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
        /// Whether what the run begins with already carries text people outside wrote: a file the owner attached, an earlier
        /// turn that had read some, what set a routine off.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        outside_text: bool,
    },
    /// The model finished one step.
    ModelFinished {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
        /// What the step cost.
        usage: Usage,
        /// The tool calls it asked for. Empty means the answer is final.
        calls: Vec<ToolCall>,
        /// Calls made to a model for this step, the first and every retry or fallback. Zero in a log written before they
        /// were counted.
        #[serde(default, skip_serializing_if = "is_zero")]
        attempts: u32,
        /// The answer says a change was made that no tool made, or says nothing at all: the model is asked once more.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        unmade_change: bool,
    },
    /// The model call failed and retrying has been given up on.
    ModelFailed {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
        /// What kind of failure.
        class: ErrorClass,
        /// Calls made to a model for this step before it was given up on.
        #[serde(default, skip_serializing_if = "is_zero")]
        attempts: u32,
    },
    /// The monthly cap refused the model call.
    AdmitDenied {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
    },
    /// The budget lets the run go on (the cap was raised, or a new month or day began).
    BudgetRaised {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
    },
    /// A tool call ended.
    ToolResult {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
        /// Which call.
        call: CallId,
        /// How it ended.
        outcome: ToolOutcome,
    },
    /// The owner answered a request for permission.
    OwnerDecision {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
        /// Which call.
        call: CallId,
        /// Whether the owner said yes.
        approve: bool,
        /// The arguments the owner allowed instead of the model's, when they changed the call before saying yes.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        edited: Option<Value>,
    },
    /// Time passed; lets the wall-clock limit fire while nothing else happens.
    Tick {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
    },
    /// The owner pressed Stop.
    Cancel {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
    },
    /// The owner pressed Pause: whatever is already running finishes, nothing new starts.
    Pause {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
    },
    /// The owner pressed Resume on a paused run.
    Resume {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
    },
    /// The owner's messages typed while the run was working are added to the conversation. The driver records this
    /// only at a step boundary, with the messages in the same log row, so no user turn can fall between a tool call
    /// and its result.
    OwnerSaid {
        /// Milliseconds on the driver's clock.
        now_ms: u64,
    },
}

impl Event {
    /// A short name for logs and error messages.
    pub fn kind(&self) -> &'static str {
        match self {
            Event::Start { .. } => "start",
            Event::ModelFinished { .. } => "model_finished",
            Event::ModelFailed { .. } => "model_failed",
            Event::AdmitDenied { .. } => "admit_denied",
            Event::BudgetRaised { .. } => "budget_raised",
            Event::ToolResult { .. } => "tool_result",
            Event::OwnerDecision { .. } => "owner_decision",
            Event::Tick { .. } => "tick",
            Event::Cancel { .. } => "cancel",
            Event::Pause { .. } => "pause",
            Event::Resume { .. } => "resume",
            Event::OwnerSaid { .. } => "owner_said",
        }
    }

    /// The driver's clock reading carried by the event.
    pub fn now_ms(&self) -> u64 {
        match self {
            Event::Start { now_ms, .. }
            | Event::ModelFinished { now_ms, .. }
            | Event::ModelFailed { now_ms, .. }
            | Event::AdmitDenied { now_ms }
            | Event::BudgetRaised { now_ms }
            | Event::ToolResult { now_ms, .. }
            | Event::OwnerDecision { now_ms, .. }
            | Event::Tick { now_ms }
            | Event::Cancel { now_ms }
            | Event::Pause { now_ms }
            | Event::Resume { now_ms }
            | Event::OwnerSaid { now_ms } => *now_ms,
        }
    }
}

/// A one-time message to the model that it seems to be going in circles.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Nudge {
    /// The pattern that triggered it.
    pub pattern: Pattern,
}

/// Something the driver must do. The state machine only describes it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "effect", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Effect {
    /// Ask the model for its next step (after `admit`).
    CallModel {
        /// Which step this will be (the first is 1).
        step: u32,
        /// A note to include, if the detectors fired once.
        nudge: Option<Nudge>,
    },
    /// Run a tool, on the server or by asking the client.
    RunTool {
        /// The call.
        call: ToolCall,
        /// Where to run it.
        site: Site,
    },
    /// Ask the owner whether a call may run.
    RequestOwner {
        /// The call waiting for permission.
        call: ToolCall,
    },
    /// Tell the model a call was refused, as data it can read.
    ReportDenied {
        /// The refused call.
        call: ToolCall,
        /// Why.
        reason: DenyReason,
    },
    /// The run is paused until the cap is raised.
    Suspend,
    /// The owner paused the run: it holds still, with its work in flight finishing, until `Release`.
    Hold,
    /// The run goes on: the owner resumed it, or the budget is back; the work that was withheld follows.
    Release,
    /// The run ended because a rule said so.
    Stop {
        /// Which rule.
        reason: StopReason,
    },
    /// The run ended with a final answer.
    Finish,
    /// The run ended because the model call failed for good.
    Fail {
        /// What kind of failure.
        class: ErrorClass,
    },
}
