//! The owner's switches for all workflows together (docs/AGENT-PLAN.md §45, "Scheduling semantics" 5, 9 and 10): pause
//! everything, quiet hours, and the share of the monthly cap background runs may spend. Pure decisions over the clock.
//!
//! A run the owner starts by pressing Run is never held by these: they are about what starts by itself.

use jiff::Timestamp;
use jiff::civil::Time;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::schedule::zone;

/// The longest a start is moved so that runs due in the same minute do not all begin together, in seconds. Under a minute,
/// so a rule that fires every minute is never pushed past its next time.
pub const MAX_JITTER_SECONDS: u64 = 45;

/// The longest a held start waits before it looks again, in seconds: the owner may change the window meanwhile.
const LOOK_AGAIN_SECONDS: u64 = 3_600;

fn default_share() -> u8 {
    20
}

/// The owner's switches for all workflows together.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Switches {
    /// Nothing starts by itself while this is on.
    #[serde(default)]
    pub paused: bool,
    /// Hours when nothing starts by itself; what came due waits for the end of them.
    #[serde(default)]
    pub quiet: Option<QuietHours>,
    /// The share of the monthly AI cap that runs started by themselves may use, in per cent.
    #[serde(default = "default_share")]
    pub background_share_percent: u8,
}

impl Default for Switches {
    fn default() -> Self {
        Self {
            paused: false,
            quiet: None,
            background_share_percent: default_share(),
        }
    }
}

/// A daily window in a time zone, as `22:00` to `07:00`. It may cross midnight.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct QuietHours {
    /// When it begins, as `HH:MM`.
    pub from: String,
    /// When it ends, as `HH:MM`.
    pub to: String,
    /// An IANA time zone name.
    pub zone: String,
}

/// Whether something that starts by itself may start now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Gate {
    /// Go ahead.
    Go,
    /// Not now: what is due waits and the host looks again after this many seconds.
    Hold {
        /// How long, at most.
        seconds: u64,
    },
    /// Not at all: the owner paused everything, so what came due is dropped rather than saved up for the day they resume.
    Stop,
}

impl Switches {
    /// What is wrong with the switches, in words.
    pub fn problems(&self) -> Vec<String> {
        let mut problems = Vec::new();
        if !(1..=100).contains(&self.background_share_percent) {
            problems
                .push("background runs may use 1 to 100 per cent of the monthly cap".to_owned());
        }
        if let Some(quiet) = &self.quiet {
            if time_of_day(&quiet.from).is_none() || time_of_day(&quiet.to).is_none() {
                problems.push("quiet hours are written as 22:00 and 07:00".to_owned());
            } else if quiet.from == quiet.to {
                problems.push(
                    "quiet hours that begin and end together are empty: leave them out".to_owned(),
                );
            }
            if zone(&quiet.zone).is_err() {
                problems.push(format!("`{}` is not a time zone", quiet.zone));
            }
        }
        problems
    }

    /// Whether something that starts by itself may start at `now`.
    pub fn gate(&self, now: Timestamp) -> Gate {
        if self.paused {
            return Gate::Stop;
        }
        match self
            .quiet
            .as_ref()
            .and_then(|quiet| quiet_remaining(quiet, now))
        {
            Some(seconds) => Gate::Hold { seconds },
            None => Gate::Go,
        }
    }
}

fn time_of_day(text: &str) -> Option<Time> {
    let (hour, minute) = text.split_once(':')?;
    if hour.len() != 2 || minute.len() != 2 {
        return None;
    }
    Time::new(hour.parse().ok()?, minute.parse().ok()?, 0, 0).ok()
}

/// How many seconds are left of the window if `now` is inside it, at least one and at most an hour.
fn quiet_remaining(quiet: &QuietHours, now: Timestamp) -> Option<u64> {
    let (from, to) = (time_of_day(&quiet.from)?, time_of_day(&quiet.to)?);
    let tz = zone(&quiet.zone).ok()?;
    let local = now.to_zoned_datetime(tz.clone());
    let clock = local.time();
    let inside = if from < to {
        from <= clock && clock < to
    } else {
        clock >= from || clock < to
    };
    if !inside {
        return None;
    }
    let mut date = local.date();
    if to <= clock {
        date = date.tomorrow().ok()?;
    }
    let end = date
        .at(to.hour(), to.minute(), 0, 0)
        .to_zoned_datetime(tz)
        .ok()?;
    let left = end.timestamp().as_second() - now.as_second();
    u64::try_from(left)
        .ok()
        .map(|left| left.clamp(1, LOOK_AGAIN_SECONDS))
}

/// Whether runs that start by themselves may still spend this month: they get `share_percent` of the cap, and
/// `spent_micros` is what they have used. A cap of nothing means no AI is allowed, so no share is left.
pub fn within_share(spent_micros: u64, cap_cents: u32, share_percent: u8) -> bool {
    // A cent is 10 000 millionths of a dollar.
    let allowed = u64::from(cap_cents) * 10_000 * u64::from(share_percent) / 100;
    spent_micros < allowed
}

/// A steady offset for a slot, so a restart does not move it and runs due together do not all start together.
pub fn jitter_seconds(key: &str) -> u64 {
    let digest = Sha256::digest(key.as_bytes());
    let mut first_eight = [0_u8; 8];
    first_eight.copy_from_slice(&digest[..8]);
    u64::from_be_bytes(first_eight) % (MAX_JITTER_SECONDS + 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(text: &str) -> Timestamp {
        text.parse().expect("a time")
    }

    fn night() -> Switches {
        Switches {
            quiet: Some(QuietHours {
                from: "22:00".into(),
                to: "07:00".into(),
                zone: "Asia/Kolkata".into(),
            }),
            ..Switches::default()
        }
    }

    #[test]
    fn pausing_stops_everything_and_nothing_is_held_by_default() {
        let paused = Switches {
            paused: true,
            ..night()
        };

        assert_eq!(paused.gate(at("2027-01-01T06:00:00Z")), Gate::Stop);
        assert_eq!(
            Switches::default().gate(at("2027-01-01T06:00:00Z")),
            Gate::Go
        );
    }

    #[test]
    fn quiet_hours_that_cross_midnight_hold_until_morning_and_never_for_more_than_an_hour_at_a_time()
     {
        // 23:30 in Kolkata: seven and a half hours left, so one hour.
        assert_eq!(
            night().gate(at("2027-01-01T18:00:00Z")),
            Gate::Hold { seconds: 3_600 }
        );
        // 06:50 in Kolkata: ten minutes left.
        assert_eq!(
            night().gate(at("2027-01-01T01:20:00Z")),
            Gate::Hold { seconds: 600 }
        );
        // 07:00 sharp is already day, and so is the middle of the afternoon.
        assert_eq!(night().gate(at("2027-01-01T01:30:00Z")), Gate::Go);
        assert_eq!(night().gate(at("2027-01-01T09:00:00Z")), Gate::Go);
    }

    #[test]
    fn a_daytime_window_holds_only_inside_it() {
        let lunch = Switches {
            quiet: Some(QuietHours {
                from: "12:00".into(),
                to: "13:00".into(),
                zone: "UTC".into(),
            }),
            ..Switches::default()
        };

        assert_eq!(
            lunch.gate(at("2027-01-01T12:30:00Z")),
            Gate::Hold { seconds: 1_800 }
        );
        assert_eq!(lunch.gate(at("2027-01-01T13:00:00Z")), Gate::Go);
        assert_eq!(lunch.gate(at("2027-01-01T11:59:00Z")), Gate::Go);
    }

    #[test]
    fn switches_that_cannot_work_are_named() {
        let bad = Switches {
            paused: false,
            quiet: Some(QuietHours {
                from: "25:00".into(),
                to: "7:00".into(),
                zone: "Mars/Olympus".into(),
            }),
            background_share_percent: 0,
        };

        let found = bad.problems().join("|");

        assert!(found.contains("1 to 100 per cent"));
        assert!(found.contains("22:00 and 07:00"));
        assert!(found.contains("Mars/Olympus"));
        assert!(Switches::default().problems().is_empty());
        assert!(night().problems().is_empty());
    }

    #[test]
    fn background_runs_may_use_their_share_of_the_cap_and_no_more() {
        // A $5 cap with a 20 % share is $1.
        assert!(within_share(999_999, 500, 20));
        assert!(!within_share(1_000_000, 500, 20));
        assert!(!within_share(0, 0, 20));
    }

    #[test]
    fn a_jitter_is_steady_for_a_key_bounded_and_spreads_keys() {
        let seconds: Vec<u64> = (0..50)
            .map(|n| jitter_seconds(&format!("schedule:a:{n}")))
            .collect();

        assert_eq!(
            jitter_seconds("schedule:a:1"),
            jitter_seconds("schedule:a:1")
        );
        assert!(seconds.iter().all(|seconds| *seconds <= MAX_JITTER_SECONDS));
        assert!(
            seconds
                .iter()
                .collect::<std::collections::BTreeSet<_>>()
                .len()
                > 10
        );
    }
}
