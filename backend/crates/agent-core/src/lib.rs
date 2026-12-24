//! Domain core of the agent harness (docs/AGENT-PLAN.md §4, §13, §17, §33).
//!
//! Pure data and functions: the run state machine, policy, stop rules and stagnation detectors. It knows
//! nothing about any one app's content, its user interface, databases, HTTP or any model provider, so any host can use it.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

pub mod anchor;
pub mod args;
pub mod context;
pub mod contract;
pub mod event;
pub mod frame;
pub mod hash;
pub mod ids;
pub mod message;
pub mod policy;
pub mod retrieval;
pub mod run;
pub mod stagnation;
pub mod stop;
pub mod tool;
pub mod verdict;

#[cfg(test)]
mod run_tests;

pub use context::fit_to_budget;
pub use contract::CONTRACT_VERSION;
pub use event::{Effect, ErrorClass, Event, Nudge, ToolCall, ToolErrorClass, ToolOutcome};
pub use frame::{Frame, WaitReason};
pub use ids::{CallId, IdError, Ref, RoleId, RunId, ToolName};
pub use message::{FileRef, Message, Part, Provenance, Role};
pub use policy::{Decision, DenyReason, Policy, PolicyInput, RolePolicy};
pub use run::{Config, Failure, Pending, Reject, Run, RunState, Step, Waiting, fold, step};
pub use stagnation::{Detector, DetectorConfig, Pattern};
pub use stop::{
    GIVE_UP_TOOL, Limits, SAME_FAILURE_STOPS_AT, StopReason, Usage, check_limits, give_up_reason,
};
pub use tool::{EffectClass, Idempotency, Registry, RegistryError, Site, ToolDescriptor};
pub use verdict::{Finding, REJECTED_PREFIX, Verdict, rejection_message};
