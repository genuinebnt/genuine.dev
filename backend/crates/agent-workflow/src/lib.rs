//! Saved routines that run on a trigger (docs/AGENT-PLAN.md §45): what one is, whether a definition may be saved, when a
//! schedule fires, and what to do with runs that were missed, overlap or keep failing.
//!
//! No IO and no clock of its own: the host stores definitions, keeps the due slots and starts the runs, and asks this crate
//! the questions that must be answered the same way everywhere.

pub mod definition;
pub mod diff;
pub mod dry;
pub mod policy;
pub mod run;
pub mod schedule;
pub mod step;
pub mod switches;
pub mod trigger;

pub use definition::{CheckInfo, Known, Limits, Trigger, Workflow, fill, placeholders};
pub use diff::{Change, diff};
pub use dry::{DryRun, DryStep, Recorded, Rehearsal};
/// A moment in time, as the schedule maths and the host exchange them.
pub use jiff::Timestamp;
pub use policy::{Decision, Missed, Overlap, OverlapDecision};
pub use run::{Advance, Atom, CheckResult, Context, Fault, Next, Outcome, Progress};
pub use schedule::{Rule, RuleError};
pub use step::{Compare, Dialog, DocumentFrom, Predicate, Step};
pub use switches::{Gate, QuietHours, Switches};
