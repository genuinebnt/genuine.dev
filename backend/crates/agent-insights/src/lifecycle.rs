use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use time::{Duration, OffsetDateTime};

use crate::finding::{Finding, Severity, facts_hash, fnv1a, key};

/// Where a stored insight is in its life.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum State {
    /// Never shown yet.
    New,
    /// Shown at least once.
    Seen,
    /// Hidden until a date.
    Snoozed,
    /// Hidden for as long as the finding keeps firing.
    Dismissed,
    /// Acted on, or no longer true.
    Done,
}

impl State {
    /// The stored word.
    pub fn as_str(self) -> &'static str {
        match self {
            State::New => "new",
            State::Seen => "seen",
            State::Snoozed => "snoozed",
            State::Dismissed => "dismissed",
            State::Done => "done",
        }
    }

    /// The other direction of [`State::as_str`]; an unknown word reads as done, so it never shows.
    pub fn from_word(word: &str) -> Self {
        match word {
            "new" => State::New,
            "seen" => State::Seen,
            "snoozed" => State::Snoozed,
            "dismissed" => State::Dismissed,
            _ => State::Done,
        }
    }
}

/// What the store already holds about one finding.
#[derive(Debug, Clone, PartialEq)]
pub struct Stored {
    /// The finding's [`key`].
    pub key: String,
    /// The detector that raised it.
    pub detector: String,
    /// Its state now.
    pub state: State,
    /// When a snooze ends.
    pub snoozed_until: Option<OffsetDateTime>,
    /// The [`facts_hash`] it was last written with.
    pub facts_hash: String,
    /// When it was first raised.
    pub first_seen: OffsetDateTime,
}

/// What a detector run changes in the store.
#[derive(Debug, Default, PartialEq)]
pub struct Plan {
    /// Findings with no row yet.
    pub insert: Vec<Finding>,
    /// Findings whose row exists and is still live: rewrite the numbers and the sentence, keep the state.
    pub update: Vec<Finding>,
    /// Keys of live rows the detectors no longer raise: the condition cleared.
    pub resolve: Vec<String>,
    /// Keys of rows that were done or snoozed and fire again: shown anew.
    pub reopen: Vec<String>,
}

/// Compares this run's findings with the rows already stored.
///
/// A dismissed finding stays dismissed while it keeps firing; once the condition clears it is done, and if it
/// returns later it is a new insight. A snooze ends by itself at its date. Detectors switched off in `off` are
/// treated as raising nothing, so their live rows resolve.
pub fn reconcile(
    stored: &[Stored],
    found: &[Finding],
    off: &HashSet<String>,
    now: OffsetDateTime,
) -> Plan {
    let mut plan = Plan::default();
    let mut seen = HashSet::new();
    for finding in found
        .iter()
        .filter(|finding| !off.contains(&finding.detector))
    {
        let id = key(&finding.detector, &finding.subject);
        if !seen.insert(id.clone()) {
            continue;
        }
        match stored.iter().find(|row| row.key == id) {
            None => plan.insert.push(finding.clone()),
            Some(row) if row.state == State::Done => plan.reopen.push(id.clone()),
            Some(row)
                if row.state == State::Snoozed
                    && row.snoozed_until.is_some_and(|until| until <= now) =>
            {
                plan.reopen.push(id.clone());
            }
            Some(_) => {}
        }
        if stored
            .iter()
            .any(|row| row.key == id && row.state != State::Done)
            || plan.reopen.contains(&id)
        {
            plan.update.push(finding.clone());
        }
    }
    for row in stored {
        if row.state != State::Done && !seen.contains(&row.key) {
            plan.resolve.push(row.key.clone());
        }
    }
    plan
}

/// Whether a row's facts changed since its wording was written.
pub fn facts_changed(stored_hash: &str, finding: &Finding) -> bool {
    stored_hash != facts_hash(&finding.facts)
}

/// Newer findings count for more: full weight for a week, then halving every three weeks, never below a third.
pub fn freshness(first_seen: OffsetDateTime, now: OffsetDateTime) -> f32 {
    let days = (now - first_seen).whole_days().max(0) as f32;
    if days <= 7.0 {
        1.0
    } else {
        (0.5_f32.powf((days - 7.0) / 21.0)).max(0.33)
    }
}

/// Value × confidence × freshness, nudged by severity so a warning beats a note of the same worth.
pub fn score(finding: &Finding, first_seen: OffsetDateTime, now: OffsetDateTime) -> f32 {
    rank(
        finding.severity,
        finding.value,
        finding.confidence,
        first_seen,
        now,
    )
}

/// [`score`] for a stored row, which keeps the parts of a finding but not the finding.
pub fn rank(
    severity: Severity,
    value: f32,
    confidence: f32,
    first_seen: OffsetDateTime,
    now: OffsetDateTime,
) -> f32 {
    let weight = match severity {
        Severity::Act => 1.0,
        Severity::Warn => 0.85,
        Severity::Note => 0.7,
        Severity::Calm => 0.5,
    };
    value * confidence * freshness(first_seen, now) * weight
}

/// Where a calm finding stands among its equals on `day`: a number that stays the same all day and is another tomorrow, so
/// what fills a free place changes from day to day and not under the reader's eyes.
pub fn turn(id: &str, day: &str) -> u64 {
    fnv1a(format!("{day}\u{1f}{id}").as_bytes())
}

/// The best `limit` of `items` by score, best first. Ties keep their order.
pub fn top<T>(mut items: Vec<(f32, T)>, limit: usize) -> Vec<T> {
    items.sort_by(|a, b| b.0.total_cmp(&a.0));
    items
        .into_iter()
        .take(limit)
        .map(|(_, item)| item)
        .collect()
}

/// Share of a detector's insights the owner acted on over `window`: the numbers behind the demotion prompt.
/// `None` until at least `minimum` were shown, because a rate over two cards says nothing.
pub fn acted_on_rate(shown: u32, acted: u32, minimum: u32) -> Option<f32> {
    (shown >= minimum).then_some(acted as f32 / shown as f32)
}

/// The most a detector's rank can be lowered by cards the owner dismissed.
const DISMISSAL_PENALTY_MAX: f32 = 0.5;
/// A detector whose cards were dismissed at least this often is offered for switching off.
const MOSTLY_DISMISSED: f32 = 0.5;

/// What to multiply a detector's rank by, learned from the owner's answers: 1 until `minimum` cards were shown, then
/// lower the larger the share that was dismissed, never below half so a kind is quieter but not silenced.
pub fn dismissal_weight(shown: u32, dismissed: u32, minimum: u32) -> f32 {
    if shown < minimum {
        return 1.0;
    }
    1.0 - DISMISSAL_PENALTY_MAX * dismissed.min(shown) as f32 / shown as f32
}

/// Whether most of a detector's cards were dismissed, which is when Settings suggests switching it off.
pub fn mostly_dismissed(shown: u32, dismissed: u32, minimum: u32) -> bool {
    shown >= minimum && dismissed as f32 / shown as f32 >= MOSTLY_DISMISSED
}

/// A snooze of `days` from `now`.
pub fn snooze_until(now: OffsetDateTime, days: i64) -> OffsetDateTime {
    now + Duration::days(days.clamp(1, 90))
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;
    use crate::finding::{Fact, Subject};

    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn finding(detector: &str, id: &str) -> Finding {
        Finding {
            detector: detector.into(),
            subject: Subject::new("post", id),
            severity: Severity::Warn,
            facts: vec![Fact::new("days", 41, "q")],
            headline: "h".into(),
            body: "b".into(),
            action: None,
            surfaces: vec!["articles".into()],
            value: 0.8,
            confidence: 0.9,
            valid_until: None,
            ask: None,
        }
    }

    fn row(detector: &str, id: &str, state: State) -> Stored {
        Stored {
            key: key(detector, &Subject::new("post", id)),
            detector: detector.into(),
            state,
            snoozed_until: None,
            facts_hash: String::new(),
            first_seen: NOW,
        }
    }

    #[test]
    fn dismissals_lower_a_detectors_rank_only_after_enough_cards_and_never_below_half() {
        assert_eq!(dismissal_weight(7, 7, 8), 1.0);
        assert_eq!(dismissal_weight(10, 0, 8), 1.0);
        assert!((dismissal_weight(10, 4, 8) - 0.8).abs() < 1e-6);
        assert!((dismissal_weight(10, 10, 8) - 0.5).abs() < 1e-6);
    }

    #[test]
    fn a_detector_is_offered_for_switching_off_when_half_its_cards_were_dismissed() {
        assert!(mostly_dismissed(10, 5, 8));
        assert!(!mostly_dismissed(10, 4, 8));
        assert!(!mostly_dismissed(6, 6, 8));
    }

    #[test]
    fn a_finding_with_no_row_is_inserted() {
        let plan = reconcile(&[], &[finding("stale", "a")], &HashSet::new(), NOW);
        assert_eq!(plan.insert.len(), 1);
        assert!(plan.resolve.is_empty());
    }

    #[test]
    fn a_dismissed_finding_stays_dismissed_while_it_keeps_firing() {
        let plan = reconcile(
            &[row("stale", "a", State::Dismissed)],
            &[finding("stale", "a")],
            &HashSet::new(),
            NOW,
        );
        assert!(plan.insert.is_empty() && plan.reopen.is_empty());
        assert_eq!(plan.update.len(), 1);
    }

    #[test]
    fn a_finding_that_stops_firing_resolves_and_returns_as_new_if_it_comes_back() {
        let plan = reconcile(&[row("stale", "a", State::Seen)], &[], &HashSet::new(), NOW);
        assert_eq!(plan.resolve, vec![key("stale", &Subject::new("post", "a"))]);
        let back = reconcile(
            &[row("stale", "a", State::Done)],
            &[finding("stale", "a")],
            &HashSet::new(),
            NOW,
        );
        assert_eq!(back.reopen.len(), 1);
    }

    #[test]
    fn a_snooze_ends_at_its_date() {
        let mut snoozed = row("stale", "a", State::Snoozed);
        snoozed.snoozed_until = Some(NOW + Duration::days(1));
        assert!(
            reconcile(
                std::slice::from_ref(&snoozed),
                &[finding("stale", "a")],
                &HashSet::new(),
                NOW
            )
            .reopen
            .is_empty()
        );
        snoozed.snoozed_until = Some(NOW - Duration::hours(1));
        assert_eq!(
            reconcile(&[snoozed], &[finding("stale", "a")], &HashSet::new(), NOW)
                .reopen
                .len(),
            1
        );
    }

    #[test]
    fn a_detector_switched_off_resolves_its_live_rows() {
        let off = HashSet::from(["stale".to_owned()]);
        let plan = reconcile(
            &[row("stale", "a", State::New)],
            &[finding("stale", "a")],
            &off,
            NOW,
        );
        assert!(plan.insert.is_empty());
        assert_eq!(plan.resolve.len(), 1);
    }

    #[test]
    fn scores_favour_fresh_and_severe_findings_and_top_keeps_the_best() {
        let fresh = score(&finding("a", "1"), NOW, NOW);
        let old = score(&finding("a", "1"), NOW - Duration::days(70), NOW);
        assert!(fresh > old);
        assert!(old > 0.0);
        assert_eq!(
            top(
                vec![(0.2, "low"), (0.9, "high"), (0.5, "mid"), (0.1, "lowest")],
                2
            ),
            vec!["high", "mid"]
        );
    }

    #[test]
    fn a_rate_needs_a_minimum_sample() {
        assert_eq!(acted_on_rate(2, 1, 5), None);
        assert_eq!(acted_on_rate(10, 1, 5), Some(0.1));
    }
}
