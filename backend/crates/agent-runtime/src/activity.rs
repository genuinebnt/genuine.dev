//! Whether the owner is typing, and the pause that gives background work (docs/AGENT-PLAN.md §37.2, board "Capacity").
//!
//! The browser tells the host now and then that the owner is typing. Before each model call a background run asks
//! [`OwnerActivity::wait_until_quiet`], so the owner's keystrokes never share the provider connection, the database
//! pool or the two cores with work nobody is waiting for. The pause is cooperative and sits at a step boundary, where every
//! effect is already safe to stop; no run is cancelled. Waiting has a ceiling, so a long writing session cannot starve a
//! routine for ever.

use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use tokio::time::Instant;

use crate::capacity::{DecisionKind, DecisionLog};

/// Typing counts as over this long after the last report: a little longer than the browser's reporting interval, so one
/// missed report does not let background work through.
const QUIET_AFTER: Duration = Duration::from_secs(4);

/// The longest one model call waits for the owner to stop.
const LONGEST_PAUSE: Duration = Duration::from_secs(120);

/// When the owner last typed, shared by every part of a host that needs to stay out of the way.
#[derive(Debug)]
pub struct OwnerActivity {
    last_typed: Mutex<Option<Instant>>,
    decisions: DecisionLog,
}

impl OwnerActivity {
    /// An owner who has not typed yet.
    pub fn new(decisions: DecisionLog) -> Self {
        Self {
            last_typed: Mutex::new(None),
            decisions,
        }
    }

    /// The owner just typed.
    pub fn typed(&self) {
        *self
            .last_typed
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
    }

    /// How much longer typing counts as going on, or `None` when it is over.
    fn still_typing_for(&self) -> Option<Duration> {
        let last = (*self
            .last_typed
            .lock()
            .unwrap_or_else(PoisonError::into_inner))?;
        QUIET_AFTER
            .checked_sub(last.elapsed())
            .filter(|left| !left.is_zero())
    }

    /// Whether the owner typed in the last few seconds.
    pub fn is_typing(&self) -> bool {
        self.still_typing_for().is_some()
    }

    /// Returns at once when the owner is not typing; otherwise waits until they stop, for at most two minutes, and notes
    /// that it did.
    pub async fn wait_until_quiet(&self) {
        let Some(mut left) = self.still_typing_for() else {
            return;
        };
        self.decisions.note(DecisionKind::BackgroundPaused);
        let began = Instant::now();
        let mut aged = false;
        loop {
            tokio::time::sleep(left).await;
            let Some(more) = self.still_typing_for() else {
                break;
            };
            if began.elapsed() >= LONGEST_PAUSE {
                aged = true;
                break;
            }
            left = more;
        }
        self.decisions.note(DecisionKind::BackgroundResumed {
            waited: began.elapsed(),
            aged,
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn nothing_waits_when_the_owner_has_not_typed() {
        let activity = OwnerActivity::new(DecisionLog::new());
        let began = Instant::now();
        activity.wait_until_quiet().await;
        assert_eq!(began.elapsed(), Duration::ZERO);
    }

    #[tokio::test(start_paused = true)]
    async fn a_background_step_waits_until_the_owner_has_been_quiet_for_a_few_seconds() {
        let decisions = DecisionLog::new();
        let activity = OwnerActivity::new(decisions.clone());
        activity.typed();
        let began = Instant::now();
        activity.wait_until_quiet().await;
        assert_eq!(began.elapsed(), QUIET_AFTER);
        assert!(matches!(
            decisions.recent(1)[0].kind,
            DecisionKind::BackgroundResumed { aged: false, .. }
        ));
    }

    #[tokio::test(start_paused = true)]
    async fn typing_that_goes_on_extends_the_wait_but_not_past_the_ceiling() {
        let decisions = DecisionLog::new();
        let activity = std::sync::Arc::new(OwnerActivity::new(decisions.clone()));
        let typist = {
            let activity = activity.clone();
            tokio::spawn(async move {
                // Types every second for longer than a model call may wait.
                for _ in 0..200 {
                    activity.typed();
                    tokio::time::sleep(Duration::from_secs(1)).await;
                }
            })
        };
        tokio::task::yield_now().await;
        let began = Instant::now();
        activity.wait_until_quiet().await;
        let waited = began.elapsed();
        assert!(waited >= LONGEST_PAUSE && waited < LONGEST_PAUSE + QUIET_AFTER);
        assert!(matches!(
            decisions.recent(1)[0].kind,
            DecisionKind::BackgroundResumed { aged: true, .. }
        ));
        typist.abort();
    }
}
