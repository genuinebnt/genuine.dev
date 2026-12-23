//! How long background work waits after a provider refused it.

use std::time::{Duration, Instant};

const FIRST: Duration = Duration::from_secs(5 * 60);
const LONGEST: Duration = Duration::from_secs(2 * 60 * 60);

/// Work nobody waits for asks again after five minutes, then twice as long each time up to two hours: a free key counts
/// refused requests too, and a spent day is not back within minutes.
#[derive(Debug, Default)]
pub struct HoldOff {
    failures: u32,
    until: Option<Instant>,
}

impl HoldOff {
    pub fn waits(&self, now: Instant) -> bool {
        self.until.is_some_and(|until| now < until)
    }

    pub fn worked(&mut self) {
        *self = Self::default();
    }

    /// Notes a failure and returns how many there have been in a row.
    pub fn failed(&mut self, now: Instant) -> u32 {
        let wait = FIRST.saturating_mul(1 << self.failures.min(8)).min(LONGEST);
        self.failures = self.failures.saturating_add(1);
        self.until = Some(now + wait);
        self.failures
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_failure_in_a_row_waits_longer_up_to_two_hours_and_a_success_starts_over() {
        let start = Instant::now();
        let mut hold_off = HoldOff::default();
        assert!(!hold_off.waits(start));

        hold_off.failed(start);
        assert!(hold_off.waits(start + Duration::from_secs(4 * 60)));
        assert!(!hold_off.waits(start + Duration::from_secs(5 * 60)));

        for _ in 0..40 {
            hold_off.failed(start);
        }
        assert!(hold_off.waits(start + LONGEST - Duration::from_secs(1)));
        assert!(!hold_off.waits(start + LONGEST));

        hold_off.worked();
        assert!(!hold_off.waits(start));
    }
}
