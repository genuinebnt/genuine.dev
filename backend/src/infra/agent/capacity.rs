//! What the Capacity page shows (docs/redesign board 23, docs/AGENT-PLAN.md §37): the assistant's load on the server right
//! now, assembled from the owner's and the visitors' hubs, the model-call limit, the event-loop monitor and the log of what
//! was refused or held back on purpose. A snapshot of numbers already kept in memory; nothing is stored for it.

use std::time::Duration;

use agent_runtime::capacity::{Class, Decision, DecisionKind, Refusal};
use agent_runtime::hub::Load;
use agent_runtime::limit::Level;
use serde::Serialize;
use uuid::Uuid;

use crate::infra::cache::CacheMemory;

/// The plan's budget for our own time before a request leaves (docs/AGENT-PLAN.md §8.1).
const START_DELAY_BUDGET_MS: f64 = 50.0;
/// The plan's limit on how long an async worker may stall (§37.6, B14).
const EVENT_LOOP_LIMIT_MS: f64 = 1.0;
/// How many decisions the page lists.
pub const SHOWN_DECISIONS: usize = 8;

/// One class's row: how many are live of how many allowed.
#[derive(Debug, Serialize, PartialEq)]
pub struct ClassLoad {
    pub class: &'static str,
    pub live: usize,
    pub limit: usize,
}

/// The model-call limit.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct ModelCalls {
    pub in_flight: usize,
    pub limit: usize,
    pub max: usize,
}

/// What one run holds of the runs' memory.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct RunMemory {
    pub run: Uuid,
    pub visitor: bool,
    pub class: &'static str,
    pub bytes: usize,
    /// False for one that has ended and is kept a while for a page that comes back to it.
    pub live: bool,
}

/// What one of the site's caches holds, next to the runs it shares the server's memory with.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct CacheHolds {
    pub what: &'static str,
    pub bytes: u64,
    pub limit: u64,
}

/// A thing the host did on purpose, in plain words.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct Said {
    pub at_ms: u64,
    pub what: String,
    pub why: String,
}

/// The whole page.
#[derive(Debug, Serialize, PartialEq)]
pub struct Capacity {
    /// Runs going now across the owner's and the visitors' hubs.
    pub runs_now: usize,
    /// How many of those are visitors' questions.
    pub visitor_runs: usize,
    /// Launch to first model request, 99th percentile of the owner's latest interactive runs.
    pub start_delay_p99_ms: Option<f64>,
    pub start_delay_budget_ms: f64,
    pub memory_used_bytes: usize,
    pub memory_budget_bytes: usize,
    /// The runs that hold `memory_used_bytes`, the heaviest first.
    pub memory_by_run: Vec<RunMemory>,
    pub memory_by_cache: Vec<CacheHolds>,
    /// The worst an async worker stalled in the last hour.
    pub event_loop_stall_ms: f64,
    pub event_loop_limit_ms: f64,
    pub classes: Vec<ClassLoad>,
    pub model_calls: ModelCalls,
    /// Whether the owner is typing now, which is when background runs hold still.
    pub owner_typing: bool,
    pub decisions: Vec<Said>,
}

/// Milliseconds with a tenth of a millisecond of detail, which is what the budgets are stated in.
fn millis(duration: Duration) -> f64 {
    (duration.as_secs_f64() * 10_000.0).round() / 10.0
}

/// Puts what the parts report into the page.
pub fn assemble(
    owner: &Load,
    visitors: &Load,
    model_limit: Level,
    event_loop_stall: Duration,
    owner_typing: bool,
    decisions: &[Decision],
    caches: &[(&'static str, CacheMemory)],
) -> Capacity {
    let classes = Class::ALL
        .iter()
        .map(|class| ClassLoad {
            class: class.name(),
            live: owner.live[class.index()],
            limit: owner.limits[class.index()],
        })
        .collect();
    let mut memory_by_run: Vec<RunMemory> = [(owner, false), (visitors, true)]
        .into_iter()
        .flat_map(|(load, visitor)| {
            load.holdings.iter().map(move |held| RunMemory {
                run: held.run.0,
                visitor,
                class: held.class.name(),
                bytes: held.bytes,
                live: held.live,
            })
        })
        .collect();
    memory_by_run.sort_by_key(|held| std::cmp::Reverse(held.bytes));
    Capacity {
        runs_now: owner.total_live + visitors.total_live,
        visitor_runs: visitors.total_live,
        start_delay_p99_ms: owner.start_delay_p99[Class::Interactive.index()].map(millis),
        start_delay_budget_ms: START_DELAY_BUDGET_MS,
        memory_used_bytes: owner.memory_bytes + visitors.memory_bytes,
        memory_budget_bytes: owner
            .memory_limit_bytes
            .saturating_add(visitors.memory_limit_bytes),
        memory_by_run,
        memory_by_cache: caches
            .iter()
            .map(|&(what, held)| CacheHolds {
                what,
                bytes: held.bytes,
                limit: held.limit,
            })
            .collect(),
        event_loop_stall_ms: millis(event_loop_stall),
        event_loop_limit_ms: EVENT_LOOP_LIMIT_MS,
        classes,
        model_calls: ModelCalls {
            in_flight: model_limit.in_flight,
            limit: model_limit.limit,
            max: model_limit.max,
        },
        owner_typing,
        decisions: decisions.iter().map(say).collect(),
    }
}

/// A decision as a line: what the host did and why.
fn say(decision: &Decision) -> Said {
    let (what, why) = match &decision.kind {
        DecisionKind::Refused { class, reason } => (
            format!("{} run refused", class.name()),
            match reason {
                Refusal::Full => format!(
                    "all its slots were taken, retry-after {} s",
                    reason.retry_after_secs()
                ),
                Refusal::Memory => format!(
                    "the runs hold all the memory they may, retry-after {} s",
                    reason.retry_after_secs()
                ),
            },
        ),
        DecisionKind::BackgroundPaused => (
            "background run paused".to_owned(),
            "you started typing".to_owned(),
        ),
        DecisionKind::BackgroundResumed { waited, aged } => (
            "background run went on".to_owned(),
            if *aged {
                format!("it had waited {} s, as long as it may", waited.as_secs())
            } else {
                format!("you stopped typing after {} s", waited.as_secs())
            },
        ),
        DecisionKind::BackgroundSteppedAside => (
            "background run gave its place".to_owned(),
            "you asked something while every slot was taken".to_owned(),
        ),
        DecisionKind::BackgroundSteppedBack { waited, aged } => (
            "background run went on".to_owned(),
            if *aged {
                format!("it had waited {} s, as long as it may", waited.as_secs())
            } else {
                format!("a slot came free after {} s", waited.as_secs())
            },
        ),
        DecisionKind::ModelLimitChanged { from, to, why } => (
            format!("model limit {from} \u{2192} {to}"),
            (*why).to_owned(),
        ),
    };
    Said {
        at_ms: decision.at_ms,
        what,
        why,
    }
}

#[cfg(test)]
mod tests {
    use agent_core::RunId;
    use agent_runtime::hub::Holding;

    use super::*;

    fn load(live: [usize; 4], p99: Option<Duration>) -> Load {
        Load {
            live,
            limits: [4, 3, 2, 1],
            total_live: live.iter().sum(),
            total_limit: 4,
            memory_bytes: 1_000,
            memory_limit_bytes: 4_000,
            start_delay_p99: [p99, None, None, None],
            holdings: vec![Holding {
                run: RunId(Uuid::from_u128(live[0] as u128)),
                class: Class::Interactive,
                bytes: 500 * live[0],
                live: true,
            }],
        }
    }

    #[test]
    fn runs_and_memory_add_up_across_the_owners_and_the_visitors_hubs() {
        let page = assemble(
            &load([1, 0, 0, 1], Some(Duration::from_micros(18_400))),
            &load([2, 0, 0, 0], None),
            Level {
                limit: 6,
                in_flight: 3,
                max: 8,
            },
            Duration::from_micros(400),
            false,
            &[],
            &[(
                "posts and pages",
                CacheMemory {
                    bytes: 10,
                    limit: 20,
                },
            )],
        );
        assert_eq!(page.memory_by_cache[0].bytes, 10);
        assert_eq!(page.runs_now, 4);
        assert_eq!(page.visitor_runs, 2);
        assert_eq!(page.memory_used_bytes, 2_000);
        assert_eq!(page.memory_budget_bytes, 8_000);
        let held: Vec<_> = page
            .memory_by_run
            .iter()
            .map(|held| (held.visitor, held.bytes))
            .collect();
        assert_eq!(held, [(true, 1_000), (false, 500)], "the heaviest first");
        assert_eq!(page.start_delay_p99_ms, Some(18.4));
        assert_eq!(page.event_loop_stall_ms, 0.4);
        assert_eq!(page.classes[3].class, "background");
        assert_eq!(page.classes[3].live, 1);
    }

    #[test]
    fn a_pause_for_typing_reads_as_the_board_says() {
        let said = say(&Decision {
            at_ms: 7,
            kind: DecisionKind::BackgroundPaused,
        });
        assert_eq!(said.what, "background run paused");
        assert_eq!(said.why, "you started typing");
    }

    #[test]
    fn a_refusal_names_its_class_and_when_to_try_again() {
        let said = say(&Decision {
            at_ms: 7,
            kind: DecisionKind::Refused {
                class: Class::Background,
                reason: Refusal::Full,
            },
        });
        assert_eq!(said.what, "background run refused");
        assert!(said.why.contains("retry-after 5 s"));
    }
}
