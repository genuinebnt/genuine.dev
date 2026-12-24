//! The insights engine of docs/AGENT-PLAN.md §38.
//!
//! An insight is a short, evidence-backed observation with a next step. Detectors are deterministic: they read
//! facts a host prepared and return [`Finding`]s with a fixed sentence, so everything works with no model.
//! The engine decides what is new, what has resolved, what stays dismissed, what is snoozed and which three to
//! show. A model may only reword a finding, and [`verify`] refuses wording that uses a number or a name the
//! facts do not contain. Nothing here knows what the host's content is.

mod finding;
mod lifecycle;
mod verify;

pub use finding::{Action, Ask, Detector, Fact, Finding, Severity, Subject, facts_hash, key};
pub use lifecycle::{
    Plan, State, Stored, acted_on_rate, dismissal_weight, facts_changed, freshness,
    mostly_dismissed, rank, reconcile, score, snooze_until, top, turn,
};
pub use verify::verify;
