//! What to do with slots that came due while nothing ran, with a run that overlaps the last, and with a routine that keeps
//! failing (docs/AGENT-PLAN.md §45, "Scheduling semantics" 2, 3 and 7). Pure decisions over times and counts.

use jiff::Timestamp;
use serde::{Deserialize, Serialize};

/// A slot this late or later is "missed": the server was down, or busy, when it came due.
pub const GRACE_SECONDS: i64 = 5 * 60;

/// The most missed slots a `run_all` workflow catches up with.
pub const RUN_ALL_CAP: usize = 5;

/// A routine that fails this many times in a row is switched off, with a note saying why.
pub const DISABLE_AFTER_FAILURES: u32 = 3;

/// What happens to slots that came due while the app was not running them.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Missed {
    /// Leave them; the next slot runs as usual.
    Skip,
    /// Catch up with the latest missed slot only.
    #[default]
    RunOnce,
    /// Catch up with every missed slot, at most [`RUN_ALL_CAP`] of the latest.
    RunAll,
}

/// What happens when a slot comes due while the routine's last run is still going.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Overlap {
    /// The new slot is skipped and says so.
    #[default]
    Skip,
    /// The new slot waits for the old run; at most one waits.
    QueueOne,
    /// The old run is stopped and the new slot starts.
    CancelOld,
}

/// What to do with one due slot.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    /// Start it.
    Run,
    /// It was missed and the policy leaves it. The text is what to show.
    Missed(&'static str),
}

/// What to do with `due` (the due times of slots not yet started, oldest first) at `now`.
pub fn decide_missed(
    policy: Missed,
    now: Timestamp,
    due: &[Timestamp],
) -> Vec<(Timestamp, Decision)> {
    let late = |at: &Timestamp| now.as_second() - at.as_second() > GRACE_SECONDS;
    let (old, on_time): (Vec<Timestamp>, Vec<Timestamp>) = due.iter().copied().partition(late);
    let mut decided: Vec<(Timestamp, Decision)> = Vec::new();
    // A slot that is on time runs whatever the policy says; the policy is about the ones the app was too late for.
    let catch_up = match policy {
        Missed::Skip => 0,
        Missed::RunOnce if on_time.is_empty() => 1,
        Missed::RunOnce => 0,
        Missed::RunAll => RUN_ALL_CAP,
    };
    let first_caught_up = old.len().saturating_sub(catch_up);
    for (index, at) in old.iter().enumerate() {
        decided.push(if index >= first_caught_up {
            (*at, Decision::Run)
        } else {
            (*at, Decision::Missed(missed_reason(policy, catch_up)))
        });
    }
    decided.extend(on_time.into_iter().map(|at| (at, Decision::Run)));
    decided
}

fn missed_reason(policy: Missed, catch_up: usize) -> &'static str {
    match (policy, catch_up) {
        (Missed::Skip, _) => "the app was not running it, and this workflow skips missed runs",
        (Missed::RunOnce, 0) => "a later run covers it",
        (Missed::RunOnce, _) => "only the latest missed run is caught up",
        (Missed::RunAll, _) => "more missed runs than the catch-up limit",
    }
}

/// What to do with a slot that comes due now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OverlapDecision {
    /// Nothing is running: start it.
    Start,
    /// Leave it, and say that the last run was still going.
    Skip,
    /// Wait for the old run to end.
    Wait,
    /// Stop the old run, then start.
    CancelThenStart,
}

/// What to do with a due slot when `running` says the last run is still going and `waiting` says a slot already waits.
pub fn decide_overlap(policy: Overlap, running: bool, waiting: bool) -> OverlapDecision {
    match (running, policy) {
        (false, _) => OverlapDecision::Start,
        (true, Overlap::Skip) => OverlapDecision::Skip,
        (true, Overlap::QueueOne) if waiting => OverlapDecision::Skip,
        (true, Overlap::QueueOne) => OverlapDecision::Wait,
        (true, Overlap::CancelOld) => OverlapDecision::CancelThenStart,
    }
}

/// Whether a routine that has failed `consecutive` times in a row is switched off.
pub fn disables(consecutive: u32) -> bool {
    consecutive >= DISABLE_AFTER_FAILURES
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(second: i64) -> Timestamp {
        Timestamp::from_second(second).expect("a timestamp")
    }

    const NOW: i64 = 1_000_000;

    #[test]
    fn a_slot_that_is_on_time_runs_under_every_policy() {
        for policy in [Missed::Skip, Missed::RunOnce, Missed::RunAll] {
            assert_eq!(
                decide_missed(policy, at(NOW), &[at(NOW - 30)]),
                [(at(NOW - 30), Decision::Run)]
            );
        }
    }

    #[test]
    fn run_once_catches_up_with_the_latest_missed_slot_only() {
        let due = [at(NOW - 7_200), at(NOW - 3_600)];

        let decided = decide_missed(Missed::RunOnce, at(NOW), &due);

        assert!(matches!(decided[0], (_, Decision::Missed(_))));
        assert_eq!(decided[1], (at(NOW - 3_600), Decision::Run));
    }

    #[test]
    fn skip_leaves_every_missed_slot_and_still_runs_the_one_on_time() {
        let due = [at(NOW - 7_200), at(NOW - 10)];

        let decided = decide_missed(Missed::Skip, at(NOW), &due);

        assert!(matches!(decided[0], (_, Decision::Missed(_))));
        assert_eq!(decided[1], (at(NOW - 10), Decision::Run));
    }

    #[test]
    fn run_all_catches_up_with_the_latest_few_and_names_the_rest_missed() {
        let due: Vec<Timestamp> = (1..=8).map(|n| at(NOW - n * 86_400)).rev().collect();

        let decided = decide_missed(Missed::RunAll, at(NOW), &due);

        let runs = decided.iter().filter(|(_, d)| *d == Decision::Run).count();
        assert_eq!((runs, decided.len()), (RUN_ALL_CAP, 8));
        assert!(
            matches!(decided[0].1, Decision::Missed(_)),
            "the oldest are the ones left"
        );
    }

    #[test]
    fn an_overlap_follows_its_policy_and_at_most_one_slot_waits() {
        assert_eq!(
            decide_overlap(Overlap::Skip, false, false),
            OverlapDecision::Start
        );
        assert_eq!(
            decide_overlap(Overlap::Skip, true, false),
            OverlapDecision::Skip
        );
        assert_eq!(
            decide_overlap(Overlap::QueueOne, true, false),
            OverlapDecision::Wait
        );
        assert_eq!(
            decide_overlap(Overlap::QueueOne, true, true),
            OverlapDecision::Skip
        );
        assert_eq!(
            decide_overlap(Overlap::CancelOld, true, false),
            OverlapDecision::CancelThenStart
        );
    }

    #[test]
    fn three_failures_in_a_row_switch_a_routine_off() {
        assert!(!disables(2));
        assert!(disables(3));
    }
}
