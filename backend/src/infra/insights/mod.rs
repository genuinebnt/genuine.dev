//! The host side of the insights engine (docs/AGENT-PLAN.md §38): what the site's detectors look at ([`pack`]),
//! where findings are kept ([`store`]), the run that connects the two ([`run`]) and the optional model wording
//! ([`phrase`]).

pub mod analytics;
pub mod assistant;
pub mod calendar;
pub mod community;
pub mod contradictions;
pub mod gather_analytics;
pub mod graph;
pub mod highlights;
pub mod operations;
pub mod owner_clock;
pub mod pack;
pub mod phrase;
pub mod run;
pub mod shape;
pub mod speed;
pub mod store;
pub mod usage;

/// The background job that looks again; its key in the jobs list.
pub const JOB_KEY: &str = "insights";
