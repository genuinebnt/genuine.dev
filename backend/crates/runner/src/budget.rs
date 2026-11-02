//! A ceiling on runs per UTC day, so a determined visitor can spend only a bounded amount of the box's CPU.
//!
//! Per-IP limits live in the API (it sees the client address); this is the backstop that holds even if
//! those are evaded with many addresses.

use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const SECONDS_PER_DAY: u64 = 86_400;

pub struct DailyBudget {
    limit: u32,
    used: Mutex<(u64, u32)>,
}

impl DailyBudget {
    pub fn new(limit: u32) -> Self {
        Self {
            limit,
            used: Mutex::new((0, 0)),
        }
    }

    /// Counts one run against today's budget; false when it is spent.
    pub fn try_spend(&self) -> bool {
        self.try_spend_on(current_day())
    }

    fn try_spend_on(&self, day: u64) -> bool {
        let mut used = self
            .used
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if used.0 != day {
            *used = (day, 0);
        }
        if used.1 >= self.limit {
            return false;
        }
        used.1 += 1;
        true
    }
}

fn current_day() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs() / SECONDS_PER_DAY)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_runs_once_the_day_is_spent() {
        let budget = DailyBudget::new(2);
        assert!(budget.try_spend_on(10));
        assert!(budget.try_spend_on(10));
        assert!(!budget.try_spend_on(10));
    }

    #[test]
    fn a_new_day_starts_with_a_fresh_budget() {
        let budget = DailyBudget::new(1);
        assert!(budget.try_spend_on(10));
        assert!(!budget.try_spend_on(10));
        assert!(budget.try_spend_on(11));
    }
}
