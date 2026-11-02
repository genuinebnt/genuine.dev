//! Turns what the drills and backups have recorded into one verdict for the Status page, the
//! health card and Settings → Backup. Pure, so every rule is a test.

use serde::Serialize;
use time::{Duration, OffsetDateTime};

/// A dump older than this means the nightly job stopped.
const DUMP_STALE_AFTER: Duration = Duration::hours(48);
/// The slowest content schedule is weekly, plus a day of slack.
const CONTENT_STALE_AFTER: Duration = Duration::days(8);
/// Drills run monthly; a missed one is noticed after ten extra days.
const DRILL_OVERDUE_AFTER: Duration = Duration::days(40);
/// A dump drill waits for the host to claim it; this long unclaimed means the host is not polling.
const DUMP_DRILL_UNCLAIMED_AFTER: Duration = Duration::days(2);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Alert {
    Ok,
    /// No drill has ever finished: nothing is wrong yet, nothing is proven either.
    NeverProven,
    /// The newest drill of some source failed.
    Failing,
    /// The newest good backup is too old for its schedule.
    StaleBackup,
    /// Drills passed once but none has for longer than a month.
    Overdue,
    /// A queued dump drill that the host never picked up.
    Stalled,
}

/// A finished drill, reduced to what the verdict needs.
#[derive(Debug, Clone)]
pub struct FinishedDrill {
    pub source: &'static str,
    pub ok: bool,
    pub finished_at: OffsetDateTime,
    pub failure: Option<String>,
}

#[derive(Debug, Clone)]
pub struct Evidence {
    pub now: OffsetDateTime,
    pub newest_good_dump: Option<OffsetDateTime>,
    /// `None` also when the owner has not set up content backups, or runs them only by hand.
    pub newest_good_content: Option<OffsetDateTime>,
    pub content_backup_is_scheduled: bool,
    /// The newest finished drill of each source.
    pub latest_finished: Vec<FinishedDrill>,
    pub newest_passed_drill: Option<OffsetDateTime>,
    pub oldest_unclaimed_dump_drill: Option<OffsetDateTime>,
}

/// The verdict and a sentence that says why, worded for the owner.
pub fn assess(evidence: &Evidence) -> (Alert, String) {
    let now = evidence.now;
    if let Some(failed) = evidence.latest_finished.iter().find(|drill| !drill.ok) {
        let reason = failed.failure.as_deref().unwrap_or("no reason recorded");
        return (
            Alert::Failing,
            format!(
                "The latest {} restore drill failed: {reason}",
                failed.source
            ),
        );
    }
    match evidence.newest_good_dump {
        Some(at) if now - at > DUMP_STALE_AFTER => {
            return (
                Alert::StaleBackup,
                format!(
                    "The newest good database dump is {} days old; the nightly backup has stopped.",
                    (now - at).whole_days()
                ),
            );
        }
        None if !evidence.latest_finished.is_empty() => {
            return (
                Alert::StaleBackup,
                "No database dump has been reported yet.".to_owned(),
            );
        }
        _ => {}
    }
    if evidence.content_backup_is_scheduled
        && evidence
            .newest_good_content
            .is_none_or(|at| now - at > CONTENT_STALE_AFTER)
    {
        return (
            Alert::StaleBackup,
            "The GitHub content backup has not succeeded within its schedule.".to_owned(),
        );
    }
    if let Some(queued) = evidence.oldest_unclaimed_dump_drill
        && now - queued > DUMP_DRILL_UNCLAIMED_AFTER
    {
        return (
            Alert::Stalled,
            format!(
                "A database restore drill has waited {} days for the server to run it; check the restore-drill cron job.",
                (now - queued).whole_days()
            ),
        );
    }
    match evidence.newest_passed_drill {
        None => (
            Alert::NeverProven,
            "No restore drill has finished yet.".to_owned(),
        ),
        Some(at) if now - at > DRILL_OVERDUE_AFTER => (
            Alert::Overdue,
            format!(
                "The last passing restore drill was {} days ago.",
                (now - at).whole_days()
            ),
        ),
        Some(_) => (
            Alert::Ok,
            "Backups restore: the latest drills passed.".to_owned(),
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    const NOW: OffsetDateTime = datetime!(2026-11-10 12:00 UTC);

    fn healthy() -> Evidence {
        Evidence {
            now: NOW,
            newest_good_dump: Some(NOW - Duration::hours(9)),
            newest_good_content: Some(NOW - Duration::hours(9)),
            content_backup_is_scheduled: true,
            latest_finished: vec![FinishedDrill {
                source: "content",
                ok: true,
                finished_at: NOW - Duration::days(9),
                failure: None,
            }],
            newest_passed_drill: Some(NOW - Duration::days(9)),
            oldest_unclaimed_dump_drill: None,
        }
    }

    #[test]
    fn recent_backups_and_a_recent_passing_drill_are_fine() {
        assert_eq!(assess(&healthy()).0, Alert::Ok);
    }

    #[test]
    fn a_failed_drill_wins_over_everything_else_and_carries_its_reason() {
        let mut evidence = healthy();
        evidence.newest_good_dump = None;
        evidence.latest_finished.push(FinishedDrill {
            source: "dump",
            ok: false,
            finished_at: NOW,
            failure: Some("documents is empty".to_owned()),
        });
        let (alert, reason) = assess(&evidence);
        assert_eq!(alert, Alert::Failing);
        assert!(reason.contains("dump") && reason.contains("documents is empty"));
    }

    #[test]
    fn a_dump_older_than_two_days_is_stale() {
        let mut evidence = healthy();
        evidence.newest_good_dump = Some(NOW - Duration::days(3));
        assert_eq!(assess(&evidence).0, Alert::StaleBackup);
    }

    #[test]
    fn content_backup_run_only_by_hand_is_never_stale() {
        let mut evidence = healthy();
        evidence.content_backup_is_scheduled = false;
        evidence.newest_good_content = None;
        assert_eq!(assess(&evidence).0, Alert::Ok);
    }

    #[test]
    fn scheduled_content_backup_that_never_succeeded_is_stale() {
        let mut evidence = healthy();
        evidence.newest_good_content = None;
        assert_eq!(assess(&evidence).0, Alert::StaleBackup);
    }

    #[test]
    fn a_dump_drill_nobody_claimed_for_days_is_stalled() {
        let mut evidence = healthy();
        evidence.oldest_unclaimed_dump_drill = Some(NOW - Duration::days(3));
        assert_eq!(assess(&evidence).0, Alert::Stalled);
    }

    #[test]
    fn no_drill_passing_for_over_forty_days_is_overdue() {
        let mut evidence = healthy();
        evidence.newest_passed_drill = Some(NOW - Duration::days(41));
        assert_eq!(assess(&evidence).0, Alert::Overdue);
    }

    #[test]
    fn a_site_that_never_drilled_is_unproven_not_alarming() {
        let evidence = Evidence {
            latest_finished: vec![],
            newest_passed_drill: None,
            ..healthy()
        };
        assert_eq!(assess(&evidence).0, Alert::NeverProven);
    }
}
