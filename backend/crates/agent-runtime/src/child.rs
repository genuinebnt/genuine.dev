//! Child runs (plan §62 C1): a tool starts a second run, with its own context and a share of the caller's budget, and
//! hands the caller its answer instead of its transcript.
//!
//! The child is an ordinary run on a [`Hub`], so it is logged, capped and stoppable like any other. What is specific to
//! being a child lives here: how much of the parent's budget it may use ([`slice()`]), and following it to its end while
//! the parent's own Stop reaches it ([`follow`]). The host decides which tools a child has; a child that is not given
//! the tool that starts children cannot start any, which is what keeps the depth at one.

use agent_core::{Effect, Frame, Limits, RunId, RunState, Usage};
use agent_ports::{BudgetLeft, CancellationToken, Inbound};

use crate::hub::{Hub, Watch};

/// What a child run may use: its own limits, cut down to `percent` of what its parent has left. `None` when that leaves
/// the child nothing to work with (no step, token, cent or second), so the parent is told plainly instead of the child
/// starting and stopping at once.
pub fn slice(own: Limits, parent: BudgetLeft, percent: u64) -> Option<Limits> {
    let share = |left: u64| left.saturating_mul(percent.min(100)) / 100;
    let limits = Limits {
        max_steps: own
            .max_steps
            .min(u32::try_from(share(u64::from(parent.steps))).unwrap_or(u32::MAX)),
        max_tokens: own.max_tokens.min(share(parent.tokens)),
        max_cost_micros: own.max_cost_micros.min(share(parent.cost_micros)),
        max_wall_ms: own.max_wall_ms.min(share(parent.wall_ms)),
        ..own
    };
    let usable = limits.max_steps > 0
        && limits.max_tokens > 0
        && limits.max_cost_micros > 0
        && limits.max_wall_ms > 0;
    usable.then_some(limits)
}

/// How a child ended.
#[derive(Debug, Clone, PartialEq)]
pub struct Ended {
    /// What it said after its last tool call: its answer.
    pub answer: String,
    /// What it used, for the parent to count.
    pub usage: Usage,
    /// Where the run stood at the end: `Done`, or the reason it stopped early.
    pub state: RunState,
    /// Whether the child read text people outside wrote, which its answer may repeat: its parent has read it then too.
    pub outside_text: bool,
}

/// Why a child gave no answer.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum Lost {
    /// The parent was stopped, so the child was stopped with it.
    #[error("the parent run ended, so the child run was stopped")]
    ParentEnded,
    /// The budget stopped the child. Its parent is waiting for an answer now, so it is stopped instead of kept until there is
    /// budget again.
    #[error("the AI budget is used up, so the child run was stopped")]
    OutOfBudget,
    /// The driver could not carry the child on.
    #[error("the child run could not be driven: {0}")]
    Failed(String),
    /// The child's frames ended without a last one: the process is stopping.
    #[error("the child run's stream ended without an answer")]
    Dropped,
}

/// Follows `child` to its end. `parent_ended` firing stops the child through its inbox, so a parent's Stop (or its time
/// running out) never leaves a child spending in the background. `on_frame` sees every frame but the text, so the parent
/// can report progress.
pub async fn follow(
    hub: &Hub,
    child: RunId,
    mut watch: Watch,
    parent_ended: &CancellationToken,
    mut on_frame: impl FnMut(&Frame),
) -> Result<Ended, Lost> {
    let mut answer = String::new();
    loop {
        let frame = tokio::select! {
            frame = watch.next() => frame,
            () = parent_ended.cancelled() => {
                // Not live any more means it already ended, which is as stopped as it needs to be.
                let _ = hub.deliver(child, Inbound::Cancel);
                return Err(Lost::ParentEnded);
            }
        };
        match frame {
            None => return Err(Lost::Dropped),
            Some(Frame::Text { text }) => answer.push_str(&text),
            Some(Frame::Finished { run }) => {
                return Ok(Ended {
                    // The words after a tool call come as a paragraph of their own; the blank line before them is not part of the answer.
                    answer: answer.trim_start().to_owned(),
                    usage: run.usage,
                    state: run.state,
                    outside_text: run.outside_text,
                });
            }
            Some(Frame::Failed { message }) => return Err(Lost::Failed(message)),
            Some(Frame::Effect {
                effect: Effect::Suspend,
            }) => {
                let _ = hub.deliver(child, Inbound::Cancel);
                return Err(Lost::OutOfBudget);
            }
            Some(other) => {
                // Words said before a tool call are the child thinking aloud; only what follows the last one is the answer.
                if matches!(other, Frame::Effect { .. }) {
                    answer.clear();
                }
                on_frame(&other);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parent(steps: u32, tokens: u64, cost_micros: u64, wall_ms: u64) -> BudgetLeft {
        BudgetLeft {
            steps,
            tokens,
            cost_micros,
            wall_ms,
        }
    }

    fn own() -> Limits {
        Limits {
            max_steps: 6,
            max_tokens: 30_000,
            max_cost_micros: 100_000,
            max_wall_ms: 60_000,
            ..Limits::default()
        }
    }

    #[test]
    fn a_child_never_gets_more_than_its_own_limits_nor_more_than_its_share_of_what_the_parent_has_left()
     {
        let rich = slice(own(), parent(40, 1_000_000, 5_000_000, 600_000), 50).expect("slice");
        assert_eq!(
            (
                rich.max_steps,
                rich.max_tokens,
                rich.max_cost_micros,
                rich.max_wall_ms
            ),
            (6, 30_000, 100_000, 60_000),
            "a rich parent leaves the child its own limits"
        );

        let poor = slice(own(), parent(8, 10_000, 40_000, 20_000), 50).expect("slice");
        assert_eq!(
            (
                poor.max_steps,
                poor.max_tokens,
                poor.max_cost_micros,
                poor.max_wall_ms
            ),
            (4, 5_000, 20_000, 10_000),
            "half of what is left"
        );
    }

    #[test]
    fn a_parent_with_nothing_left_in_any_measure_cannot_start_a_child() {
        assert_eq!(
            slice(own(), parent(1, 10_000, 40_000, 20_000), 50),
            None,
            "one step halves to none"
        );
        assert_eq!(slice(own(), parent(8, 0, 40_000, 20_000), 50), None);
        assert_eq!(slice(own(), parent(8, 10_000, 0, 20_000), 50), None);
        assert_eq!(slice(own(), parent(8, 10_000, 40_000, 0), 50), None);
    }

    #[test]
    fn a_share_above_a_hundred_percent_is_a_hundred() {
        let all = slice(own(), parent(4, 10_000, 40_000, 20_000), 900).expect("slice");
        assert_eq!((all.max_steps, all.max_tokens), (4, 10_000));
    }
}
