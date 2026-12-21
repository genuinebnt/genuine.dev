//! Saved routines that run on a trigger (docs/AGENT-PLAN.md §45): what one is, whether a definition may be saved, when a
//! schedule fires, and what to do with runs that were missed, overlap or keep failing.
//!
//! No IO and no clock of its own: the host stores definitions, keeps the due slots and starts the runs, and asks this crate
//! the questions that must be answered the same way everywhere.

pub mod definition;
pub mod policy;
pub mod schedule;

pub use definition::{Known, Limits, Step, Trigger, Workflow, fill, placeholders};
/// A moment in time, as the schedule maths and the host exchange them.
pub use jiff::Timestamp;
pub use policy::{Decision, Missed, Overlap, OverlapDecision};
pub use schedule::{Rule, RuleError};
