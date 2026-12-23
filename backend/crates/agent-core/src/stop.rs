//! Stop rules: every way a run can be ended or paused, each with a limit and a reason the owner can read.

use serde::{Deserialize, Serialize};

use crate::stagnation::Pattern;

/// Tokens and money used so far. Money is in millionths of a dollar so it stays an integer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Usage {
    /// Tokens sent to the model.
    pub input_tokens: u64,
    /// Tokens the model produced.
    pub output_tokens: u64,
    /// Cost in millionths of a dollar.
    pub cost_micros: u64,
    /// The part of `input_tokens` the provider read from its prompt cache.
    #[serde(default)]
    pub cache_read_tokens: u64,
    /// The part of `input_tokens` the provider wrote to its prompt cache.
    #[serde(default)]
    pub cache_write_tokens: u64,
}

impl Usage {
    /// Input plus output tokens.
    pub fn total_tokens(&self) -> u64 {
        self.input_tokens.saturating_add(self.output_tokens)
    }

    /// Adds another reading, saturating instead of overflowing.
    pub fn plus(self, other: Usage) -> Usage {
        Usage {
            input_tokens: self.input_tokens.saturating_add(other.input_tokens),
            output_tokens: self.output_tokens.saturating_add(other.output_tokens),
            cost_micros: self.cost_micros.saturating_add(other.cost_micros),
            cache_read_tokens: self
                .cache_read_tokens
                .saturating_add(other.cache_read_tokens),
            cache_write_tokens: self
                .cache_write_tokens
                .saturating_add(other.cache_write_tokens),
        }
    }
}

/// Per-run limits. They come from Settings and are checked in code, never by the prompt.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Limits {
    /// Most model calls in one run.
    pub max_steps: u32,
    /// Longest a run may take, in milliseconds, from its start.
    pub max_wall_ms: u64,
    /// Most tokens (input plus output) in one run. Every step reads the instructions and the tools again (about 24,000 tokens
    /// for the owner's assistant), so this has to leave room for all of `max_steps`.
    pub max_tokens: u64,
    /// Most the run may cost, in millionths of a dollar.
    pub max_cost_micros: u64,
    /// How many tool calls in a row may fail before the run stops.
    pub max_consecutive_tool_errors: u32,
    /// Longest a model call may go without sending anything, in milliseconds, before it counts as failed. A
    /// provider that stalls would otherwise hold the run until the owner presses Stop.
    #[serde(default = "default_model_idle_ms")]
    pub max_model_idle_ms: u64,
}

fn default_model_idle_ms() -> u64 {
    135_000
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            max_steps: 24,
            max_wall_ms: 720_000,
            max_tokens: 900_000,
            max_cost_micros: 500_000,
            max_consecutive_tool_errors: 3,
            max_model_idle_ms: default_model_idle_ms(),
        }
    }
}

/// Why a run stopped.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "rule", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum StopReason {
    /// The step limit was reached.
    MaxSteps,
    /// The time limit was reached.
    WallTime,
    /// The token limit was reached.
    Tokens,
    /// The per-run cost limit was reached.
    Cost,
    /// Too many tool calls failed in a row.
    ConsecutiveToolErrors,
    /// One tool failed in the same way [`SAME_FAILURE_STOPS_AT`] times: a fourth try would not end differently.
    RepeatedFailure {
        /// The tool that kept failing.
        tool: String,
    },
    /// The deterministic detectors decided the run was going in circles.
    Stagnation {
        /// What repeated.
        pattern: Pattern,
    },
    /// The model called `give_up`: it judged the task cannot be done and said why, instead of looping or guessing.
    GaveUp {
        /// The model's reason, trimmed and capped at [`GIVE_UP_REASON_MAX_CHARS`].
        reason: String,
    },
    /// The owner cancelled it.
    Cancelled,
}

/// How many times one tool may fail in the same way, in a row or not, before the run stops and says so (plan §56).
pub const SAME_FAILURE_STOPS_AT: u32 = 3;

/// The built-in tool a model calls to end its own run when it cannot do what was asked.
pub const GIVE_UP_TOOL: &str = "give_up";

/// Longest reason kept from a `give_up` call, in characters.
pub const GIVE_UP_REASON_MAX_CHARS: usize = 400;

/// The reason in a `give_up` call's arguments: trimmed, capped, and a plain sentence when the model sent none.
pub fn give_up_reason(args: &serde_json::Value) -> String {
    let said = args
        .get("reason")
        .and_then(serde_json::Value::as_str)
        .map(str::trim)
        .filter(|reason| !reason.is_empty());
    match said {
        Some(reason) => reason.chars().take(GIVE_UP_REASON_MAX_CHARS).collect(),
        None => "The assistant stopped without giving a reason.".to_owned(),
    }
}

/// Which limit, if any, the run has passed.
pub fn check_limits(
    limits: &Limits,
    steps: u32,
    usage: &Usage,
    elapsed_ms: u64,
) -> Option<StopReason> {
    if steps >= limits.max_steps {
        return Some(StopReason::MaxSteps);
    }
    if elapsed_ms >= limits.max_wall_ms {
        return Some(StopReason::WallTime);
    }
    if usage.total_tokens() >= limits.max_tokens {
        return Some(StopReason::Tokens);
    }
    if usage.cost_micros >= limits.max_cost_micros {
        return Some(StopReason::Cost);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_trips_within_limits() {
        assert_eq!(
            check_limits(&Limits::default(), 1, &Usage::default(), 10),
            None
        );
    }

    #[test]
    fn steps_trip_first_when_everything_is_over() {
        let usage = Usage {
            input_tokens: u64::MAX,
            output_tokens: 1,
            cost_micros: u64::MAX,
            ..Usage::default()
        };
        assert_eq!(
            check_limits(&Limits::default(), 99, &usage, u64::MAX),
            Some(StopReason::MaxSteps)
        );
    }

    #[test]
    fn each_limit_trips_on_its_own() {
        let limits = Limits::default();
        assert_eq!(
            check_limits(&limits, 0, &Usage::default(), limits.max_wall_ms),
            Some(StopReason::WallTime)
        );
        let tokens = Usage {
            input_tokens: limits.max_tokens,
            ..Usage::default()
        };
        assert_eq!(
            check_limits(&limits, 0, &tokens, 0),
            Some(StopReason::Tokens)
        );
        let cost = Usage {
            cost_micros: limits.max_cost_micros,
            ..Usage::default()
        };
        assert_eq!(check_limits(&limits, 0, &cost, 0), Some(StopReason::Cost));
    }

    #[test]
    fn usage_addition_saturates() {
        let big = Usage {
            input_tokens: u64::MAX,
            output_tokens: 0,
            cost_micros: 0,
            ..Usage::default()
        };
        assert_eq!(big.plus(big).input_tokens, u64::MAX);
    }
}
