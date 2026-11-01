//! How many wrong passphrases the sign-in form allows before it locks, and for how long.
//!
//! One record per client: failures count up, a success clears them, and five in a row
//! lock the form for fifteen minutes. A failure older than the lock window is forgotten,
//! so a typo yesterday doesn't count against today. Time comes in as an argument, which
//! keeps this pure and testable.

use std::time::{Duration, Instant};

/// Wrong passphrases allowed before the form locks.
pub const MAX_FAILURES: u32 = 5;
/// How long the form stays locked, and how long a single failure is remembered.
pub const LOCK_DURATION: Duration = Duration::from_secs(15 * 60);

/// What the sign-in form may do right now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LoginGate {
    Open { attempts_left: u32 },
    Locked { retry_after: Duration },
}

/// One client's recent failures.
#[derive(Debug, Clone, Default)]
pub struct LoginAttempts {
    failures: u32,
    last_failure: Option<Instant>,
    locked_until: Option<Instant>,
}

impl LoginAttempts {
    pub fn gate(&self, now: Instant) -> LoginGate {
        if let Some(until) = self.locked_until
            && now < until
        {
            return LoginGate::Locked {
                retry_after: until - now,
            };
        }
        LoginGate::Open {
            attempts_left: MAX_FAILURES - self.recent_failures(now),
        }
    }

    /// Records a wrong passphrase; the fifth in a row locks the form.
    pub fn fail(&mut self, now: Instant) -> LoginGate {
        self.failures = self.recent_failures(now) + 1;
        self.last_failure = Some(now);
        if self.failures >= MAX_FAILURES {
            self.locked_until = Some(now + LOCK_DURATION);
            self.failures = 0;
        }
        self.gate(now)
    }

    /// Whether this record still matters; stale ones can be dropped from the store.
    pub fn is_stale(&self, now: Instant) -> bool {
        self.locked_until.is_none_or(|until| now >= until) && self.recent_failures(now) == 0
    }

    fn recent_failures(&self, now: Instant) -> u32 {
        match self.last_failure {
            Some(at) if now.duration_since(at) < LOCK_DURATION => self.failures,
            _ => 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_down_then_locks_on_the_fifth_failure() {
        let start = Instant::now();
        let mut attempts = LoginAttempts::default();
        assert_eq!(attempts.gate(start), LoginGate::Open { attempts_left: 5 });
        for left in (1..5).rev() {
            assert_eq!(
                attempts.fail(start),
                LoginGate::Open {
                    attempts_left: left
                }
            );
        }
        assert_eq!(
            attempts.fail(start),
            LoginGate::Locked {
                retry_after: LOCK_DURATION
            }
        );
    }

    #[test]
    fn the_lock_lifts_after_its_duration_with_a_fresh_count() {
        let start = Instant::now();
        let mut attempts = LoginAttempts::default();
        for _ in 0..MAX_FAILURES {
            attempts.fail(start);
        }
        let later = start + LOCK_DURATION;
        assert_eq!(attempts.gate(later), LoginGate::Open { attempts_left: 5 });
        assert!(attempts.is_stale(later));
    }

    #[test]
    fn an_old_failure_is_forgotten() {
        let start = Instant::now();
        let mut attempts = LoginAttempts::default();
        attempts.fail(start);
        let next_day = start + Duration::from_secs(24 * 60 * 60);
        assert_eq!(
            attempts.fail(next_day),
            LoginGate::Open { attempts_left: 4 }
        );
    }
}
