//! Why an assistant run ended badly, as a small fixed taxonomy (docs/AGENT-PLAN.md §63 H3). The cause is written when the
//! run ends, from the state the run machine already reached, so grouping runs later needs no guessing from their logs. The
//! first part of a stored key is the family (`model`, `budget`, `stall`, `tool_errors`, `gave_up`); a refusal is `model:refused`.

use agent_core::{ErrorClass, Failure, Pattern, RunState, StopReason};

/// How a run ended when it did not end with an answer or the owner's own Stop.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FailureCause {
    /// The model call failed for good, in the given way.
    Model(ErrorClass),
    /// A limit was reached: steps, time, tokens or the per-run cost.
    Budget(Limit),
    /// Too many tool calls failed one after another.
    ToolErrors,
    /// The run went in circles and was stopped.
    Stall(Circling),
    /// The model said it could not do the task.
    GaveUp,
}

/// Which limit ended a run.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Limit {
    Steps,
    WallTime,
    Tokens,
    Cost,
}

/// What a stalled run kept doing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Circling {
    RepeatedCall,
    Alternation,
    NoProgress,
    SameRange,
    TokenGrowth,
}

impl FailureCause {
    /// The cause of a finished run's ending; `None` for a run that ended well or that the owner stopped.
    pub fn of(state: &RunState) -> Option<Self> {
        let RunState::Failed(failure) = state else {
            return None;
        };
        match failure {
            Failure::Model { class } => Some(Self::Model(*class)),
            Failure::Stopped { reason } => match reason {
                StopReason::MaxSteps => Some(Self::Budget(Limit::Steps)),
                StopReason::WallTime => Some(Self::Budget(Limit::WallTime)),
                StopReason::Tokens => Some(Self::Budget(Limit::Tokens)),
                StopReason::Cost => Some(Self::Budget(Limit::Cost)),
                StopReason::ConsecutiveToolErrors | StopReason::RepeatedFailure { .. } => {
                    Some(Self::ToolErrors)
                }
                StopReason::Stagnation { pattern } => Some(Self::Stall(match pattern {
                    Pattern::RepeatedCall { .. } => Circling::RepeatedCall,
                    Pattern::Alternation { .. } => Circling::Alternation,
                    Pattern::NoProgress { .. } => Circling::NoProgress,
                    Pattern::SameRange { .. } => Circling::SameRange,
                    Pattern::TokenGrowth { .. } => Circling::TokenGrowth,
                    // Never a reason to stop: the run is asked once and then ends as done.
                    Pattern::UnmadeChange => Circling::NoProgress,
                })),
                StopReason::GaveUp { .. } => Some(Self::GaveUp),
                // The owner's own Stop is not a fault.
                StopReason::Cancelled => None,
            },
        }
    }

    /// The stored form, stable across releases.
    pub fn key(self) -> String {
        match self {
            Self::Model(class) => format!("model:{}", error_class_key(class)),
            Self::Budget(limit) => format!(
                "budget:{}",
                match limit {
                    Limit::Steps => "steps",
                    Limit::WallTime => "wall_time",
                    Limit::Tokens => "tokens",
                    Limit::Cost => "cost",
                }
            ),
            Self::ToolErrors => "tool_errors".to_owned(),
            Self::Stall(circling) => format!(
                "stall:{}",
                match circling {
                    Circling::RepeatedCall => "repeated_call",
                    Circling::Alternation => "alternation",
                    Circling::NoProgress => "no_progress",
                    Circling::SameRange => "same_range",
                    Circling::TokenGrowth => "token_growth",
                }
            ),
            Self::GaveUp => "gave_up".to_owned(),
        }
    }
}

fn error_class_key(class: ErrorClass) -> &'static str {
    match class {
        ErrorClass::Transient => "transient",
        ErrorClass::RateLimited => "rate_limited",
        ErrorClass::Auth => "auth",
        ErrorClass::ContextTooLong => "context_too_long",
        ErrorClass::Refused => "refused",
        ErrorClass::Timeout => "timeout",
        ErrorClass::Unknown => "unknown",
    }
}

/// The words for a stored cause, for the owner. An unknown key (written by a newer release) is shown as it is.
pub fn describe(key: &str) -> String {
    let words = match key {
        "model:transient" => "the model provider kept failing",
        "model:rate_limited" => "the AI key hit its request limit",
        "model:auth" => "the model provider rejected the key",
        "model:context_too_long" => "the conversation grew past what the model accepts",
        "model:refused" => "the model refused the request",
        "model:timeout" => "the model took too long to answer",
        "model:unknown" => "the model call failed in a way that was not named",
        "budget:steps" => "it used every step it was allowed",
        "budget:wall_time" => "it ran out of time",
        "budget:tokens" => "it used every token it was allowed",
        "budget:cost" => "it reached the most one run may spend",
        "tool_errors" => "tool calls failed one after another",
        "stall:repeated_call" => "it called the same tool with the same input again and again",
        "stall:alternation" => "it went back and forth between two calls",
        "stall:no_progress" => "several steps added nothing new",
        "stall:same_range" => "it proposed the same stretch of text again and again",
        "stall:token_growth" => "it spent many tokens with nothing new to show",
        "gave_up" => "the model said it could not do the task",
        other => return other.to_owned(),
    };
    words.to_owned()
}

/// Whether the call to the model failed at the provider or for the key. A saved run is replayed with its recorded answers and
/// calls no model, so a test can never catch one of these.
pub fn is_provider_fault(key: &str) -> bool {
    matches!(
        key,
        "model:transient" | "model:rate_limited" | "model:auth" | "model:timeout" | "model:unknown"
    )
}

/// What a regression test for this cause checks, in a sentence the owner can read and a replay can grade.
pub fn expectation(key: &str) -> String {
    format!("The run does not end because {}.", describe(key))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stopped(reason: StopReason) -> RunState {
        RunState::Failed(Failure::Stopped { reason })
    }

    #[test]
    fn a_run_the_owner_stopped_or_that_finished_has_no_cause() {
        assert_eq!(FailureCause::of(&RunState::Done), None);
        assert_eq!(FailureCause::of(&RunState::Cancelled), None);
        assert_eq!(FailureCause::of(&stopped(StopReason::Cancelled)), None);
    }

    #[test]
    fn a_stall_is_named_by_what_the_run_kept_doing() {
        let cause = FailureCause::of(&stopped(StopReason::Stagnation {
            pattern: Pattern::RepeatedCall {
                tool: "site.search".into(),
                count: 3,
            },
        }));
        assert_eq!(
            cause.map(FailureCause::key).as_deref(),
            Some("stall:repeated_call")
        );
    }

    #[test]
    fn every_key_a_cause_can_write_has_words() {
        let all = [
            FailureCause::Model(ErrorClass::Transient),
            FailureCause::Model(ErrorClass::RateLimited),
            FailureCause::Model(ErrorClass::Auth),
            FailureCause::Model(ErrorClass::ContextTooLong),
            FailureCause::Model(ErrorClass::Refused),
            FailureCause::Model(ErrorClass::Timeout),
            FailureCause::Model(ErrorClass::Unknown),
            FailureCause::Budget(Limit::Steps),
            FailureCause::Budget(Limit::WallTime),
            FailureCause::Budget(Limit::Tokens),
            FailureCause::Budget(Limit::Cost),
            FailureCause::ToolErrors,
            FailureCause::Stall(Circling::RepeatedCall),
            FailureCause::Stall(Circling::Alternation),
            FailureCause::Stall(Circling::NoProgress),
            FailureCause::Stall(Circling::SameRange),
            FailureCause::Stall(Circling::TokenGrowth),
            FailureCause::GaveUp,
        ];
        for cause in all {
            let key = cause.key();
            assert_ne!(describe(&key), key, "{key} has no words");
        }
    }
}
