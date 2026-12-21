//! The host side of the insights engine (docs/AGENT-PLAN.md §38): what the site's detectors look at ([`pack`]),
//! where findings are kept ([`store`]), the run that connects the two ([`run`]) and the optional model wording
//! ([`phrase`]).

pub mod pack;
pub mod phrase;
pub mod run;
pub mod store;
