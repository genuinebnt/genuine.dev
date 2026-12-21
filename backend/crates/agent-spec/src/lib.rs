//! An agent as data (plan §36): who it is, which packs and tools it may use, how far it may go, and what it must
//! pass. A spec is plain TOML, checked when it is loaded. It only says what the agent asks for; the host's policy
//! decides what it gets (see `agent-pack`, which resolves a spec against the packs and the host's caps).

#![forbid(unsafe_code)]
#![deny(missing_docs)]

use std::collections::BTreeSet;
use std::fmt;

pub mod prompt;
pub mod skill;
mod text;

use agent_core::{IdError, Limits, RoleId, ToolName};
use serde::{Deserialize, Serialize};

/// Why a spec was refused.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SpecError {
    /// The text is not valid TOML for a spec (unknown field, wrong type, missing field).
    #[error("the spec could not be read: {0}")]
    Parse(String),
    /// A name does not follow the naming rules.
    #[error("{field} has an invalid name: {source}")]
    BadName {
        /// Which field.
        field: &'static str,
        /// What is wrong.
        source: IdError,
    },
    /// Versions start at 1.
    #[error("version must be at least 1")]
    VersionZero,
    /// A list names the same thing twice.
    #[error("{field} lists {value} more than once")]
    Duplicate {
        /// Which list.
        field: &'static str,
        /// The repeated entry.
        value: String,
    },
    /// A limit of zero would stop the run before it starts.
    #[error("limit {0} must be above zero")]
    ZeroLimit(&'static str),
    /// A stop rule that a spec may not leave out.
    #[error("stop must include {0}")]
    MissingStopRule(StopRule),
}

/// How much an agent may do, as a rank. Tier 0 only looks; each higher tier adds power. The host says which rank
/// each tool has and which rank a spec may reach.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Tier {
    /// Looks only.
    T0,
    /// Drafts and proposes.
    T1,
    /// Changes preferences the owner can undo.
    T2,
    /// Prepares actions that only a person completes.
    T3,
}

/// Rules that end a run. A spec must keep the first and last: it cannot opt out of its budget or of Stop.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum StopRule {
    /// The step, time, token and cost limits.
    Budget,
    /// The loop detectors.
    Stagnation,
    /// The owner pressing Stop.
    OwnerCancel,
}

impl fmt::Display for StopRule {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            StopRule::Budget => "budget",
            StopRule::Stagnation => "stagnation",
            StopRule::OwnerCancel => "owner_cancel",
        })
    }
}

/// Which model the agent uses: a named route the host defines, and fallbacks tried in order.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Route {
    /// The first choice.
    pub primary: String,
    /// What to try if the first is unavailable.
    #[serde(default)]
    pub fallback: Vec<String>,
}

/// What a spec asks to be limited to. Anything left out takes the host's default.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct SpecLimits {
    /// Most model calls in a run.
    pub steps: Option<u32>,
    /// Most tokens (input plus output) in a run.
    pub tokens: Option<u64>,
    /// Most tokens in one answer.
    pub output_tokens: Option<u32>,
    /// Most the run may cost, in cents.
    pub cost_cents: Option<u32>,
    /// Longest a run may take, in seconds.
    pub wall_seconds: Option<u32>,
    /// Most tools run side by side in one step.
    pub parallel_tools: Option<u32>,
}

impl SpecLimits {
    /// The run limits this spec asks for, with the host's `base` filling every gap.
    pub fn over(&self, base: Limits) -> Limits {
        Limits {
            max_steps: self.steps.unwrap_or(base.max_steps),
            max_wall_ms: self
                .wall_seconds
                .map_or(base.max_wall_ms, |s| u64::from(s) * 1_000),
            max_tokens: self.tokens.unwrap_or(base.max_tokens),
            max_cost_micros: self
                .cost_cents
                .map_or(base.max_cost_micros, |c| u64::from(c) * 10_000),
            max_consecutive_tool_errors: base.max_consecutive_tool_errors,
            max_model_idle_ms: base.max_model_idle_ms,
        }
    }

    fn check(&self) -> Result<(), SpecError> {
        let zero = [
            ("steps", self.steps == Some(0)),
            ("tokens", self.tokens == Some(0)),
            ("output_tokens", self.output_tokens == Some(0)),
            ("cost_cents", self.cost_cents == Some(0)),
            ("wall_seconds", self.wall_seconds == Some(0)),
            ("parallel_tools", self.parallel_tools == Some(0)),
        ];
        match zero.into_iter().find(|(_, is_zero)| *is_zero) {
            Some((name, _)) => Err(SpecError::ZeroLimit(name)),
            None => Ok(()),
        }
    }
}

/// What an agent may remember: which scopes it reads, and whether it may propose new memories (never write them).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct MemoryAccess {
    /// Scopes it may read.
    #[serde(default)]
    pub read: Vec<String>,
    /// Whether it may propose memories for the owner to approve.
    #[serde(default)]
    pub propose: bool,
}

/// A declarative agent.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct AgentSpec {
    /// Its name.
    pub name: String,
    /// Bumped on every change; a run records the version it used.
    pub version: u32,
    /// The role the policy table knows it by.
    pub role: RoleId,
    /// The model it uses.
    pub route: Route,
    /// Skills it may load.
    #[serde(default)]
    pub skills: Vec<String>,
    /// Packs whose tools it may use.
    #[serde(default)]
    pub packs: Vec<String>,
    /// Single tools from packs it does not list.
    #[serde(default)]
    pub tools_extra: Vec<ToolName>,
    /// The highest tier it asks for; the host may refuse.
    pub tier_ceiling: Tier,
    /// Limits it asks for.
    #[serde(default)]
    pub limits: SpecLimits,
    /// Rules that end its runs.
    pub stop: Vec<StopRule>,
    /// What it may remember.
    #[serde(default)]
    pub memory: MemoryAccess,
    /// Checks every result must pass before the owner sees it.
    #[serde(default)]
    pub must_pass: Vec<String>,
}

fn check_label(field: &'static str, value: &str) -> Result<(), SpecError> {
    RoleId::new(value)
        .map(|_| ())
        .map_err(|source| SpecError::BadName { field, source })
}

fn check_unique<T: Ord + Clone + ToString>(
    field: &'static str,
    values: &[T],
) -> Result<(), SpecError> {
    let mut seen = BTreeSet::new();
    for value in values {
        if !seen.insert(value.clone()) {
            return Err(SpecError::Duplicate {
                field,
                value: value.to_string(),
            });
        }
    }
    Ok(())
}

impl AgentSpec {
    /// Reads and checks a spec from TOML.
    pub fn from_toml(text: &str) -> Result<Self, SpecError> {
        let spec: Self =
            toml::from_str(text).map_err(|error| SpecError::Parse(error.to_string()))?;
        spec.validate()?;
        Ok(spec)
    }

    /// The spec as TOML, in the order and shape `from_toml` reads, so a form can edit the spec and show its text.
    pub fn to_toml(&self) -> Result<String, SpecError> {
        toml::to_string_pretty(self).map_err(|error| SpecError::Parse(error.to_string()))
    }

    /// Checks everything that can be checked without the packs or the host's caps.
    pub fn validate(&self) -> Result<(), SpecError> {
        check_label("name", &self.name)?;
        if self.version == 0 {
            return Err(SpecError::VersionZero);
        }
        check_label("route.primary", &self.route.primary)?;
        for fallback in &self.route.fallback {
            check_label("route.fallback", fallback)?;
        }
        for (field, list) in [
            ("skills", &self.skills),
            ("packs", &self.packs),
            ("must_pass", &self.must_pass),
            ("memory.read", &self.memory.read),
        ] {
            for entry in list {
                check_label(field, entry)?;
            }
            check_unique(field, list)?;
        }
        check_unique("tools_extra", &self.tools_extra)?;
        check_unique("stop", &self.stop)?;
        for required in [StopRule::Budget, StopRule::OwnerCancel] {
            if !self.stop.contains(&required) {
                return Err(SpecError::MissingStopRule(required));
            }
        }
        self.limits.check()
    }
}

#[cfg(test)]
mod spec_tests;
