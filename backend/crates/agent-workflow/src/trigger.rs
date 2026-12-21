//! When the quiet and state triggers fire (docs/AGENT-PLAN.md §45, Triggers). Pure rules over times and truth values: the
//! host asks its database the questions and this module says whether the answers start a run.

use jiff::Timestamp;

/// When a document last touched at `last_touched` has been quiet for `days`.
pub fn idle_from(last_touched: Timestamp, days: u32) -> Option<Timestamp> {
    last_touched
        .checked_add(jiff::SignedDuration::from_hours(i64::from(days) * 24))
        .ok()
}

/// Whether a quiet spell starts a run: it is over `days` long at `now`, and it became so after the workflow was switched on
/// at `enabled_from`. A document that was already quiet when the workflow was switched on is not nudged by surprise.
pub fn idle_fires(
    last_touched: Timestamp,
    days: u32,
    enabled_from: Timestamp,
    now: Timestamp,
) -> bool {
    idle_from(last_touched, days)
        .is_some_and(|quiet_from| quiet_from <= now && quiet_from >= enabled_from)
}

/// The name that makes one quiet spell of one document start one run, however often it is looked at. Touching the document
/// changes `last_touched`, so its next quiet spell has another name.
pub fn idle_key(workflow: &str, document: &str, last_touched: Timestamp) -> String {
    format!("idle:{workflow}:{document}:{}", last_touched.as_second())
}

/// Whether a state question starts a run: it was false and is now true. The first time it is asked only sets the baseline
/// (`was` is `None`), so switching a workflow on while the question already holds does not fire it.
pub fn crossing(was: Option<bool>, now: bool) -> bool {
    was == Some(false) && now
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(seconds: i64) -> Timestamp {
        Timestamp::from_second(seconds).expect("a time")
    }

    const DAY: i64 = 86_400;

    #[test]
    fn a_quiet_spell_fires_once_it_is_long_enough_and_not_before() {
        let touched = at(1_000_000);

        assert!(!idle_fires(
            touched,
            14,
            at(0),
            at(1_000_000 + 14 * DAY - 1)
        ));
        assert!(idle_fires(touched, 14, at(0), at(1_000_000 + 14 * DAY)));
        assert!(idle_fires(touched, 14, at(0), at(1_000_000 + 30 * DAY)));
    }

    #[test]
    fn a_document_already_quiet_when_the_workflow_was_switched_on_is_left_alone() {
        let touched = at(1_000_000);
        let switched_on = at(1_000_000 + 20 * DAY);

        assert!(!idle_fires(
            touched,
            14,
            switched_on,
            at(1_000_000 + 30 * DAY)
        ));
    }

    #[test]
    fn touching_a_document_gives_its_next_quiet_spell_another_key() {
        let first = idle_key("nudge", "doc-1", at(100));

        assert_eq!(first, idle_key("nudge", "doc-1", at(100)));
        assert_ne!(first, idle_key("nudge", "doc-1", at(200)));
        assert_ne!(first, idle_key("nudge", "doc-2", at(100)));
    }

    #[test]
    fn a_state_fires_on_the_way_up_only() {
        assert!(!crossing(None, true));
        assert!(!crossing(None, false));
        assert!(!crossing(Some(true), true));
        assert!(!crossing(Some(true), false));
        assert!(!crossing(Some(false), false));
        assert!(crossing(Some(false), true));
    }
}
