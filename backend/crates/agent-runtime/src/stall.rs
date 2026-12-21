//! How long the async workers go without being able to run a task (docs/AGENT-PLAN.md §37.1, B14).
//!
//! A task that sleeps for a few milliseconds wakes late by exactly as long as every worker was busy with something that
//! did not yield. The plan's rule is that no async worker stalls for more than a millisecond; this watches that rule in
//! production, from the same runtime the runs live on, at a cost of a hundred wake-ups a second.

use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use tokio::time::Instant;

/// How often the monitor wakes.
const TICK: Duration = Duration::from_millis(10);

/// Tokio's timer fires on a millisecond boundary, so a wake-up is up to this late with nothing wrong.
const TIMER_GRANULARITY: Duration = Duration::from_millis(1);

/// The span the page reports over.
const WINDOW_MINUTES: u64 = 60;

#[derive(Debug, Clone, Copy, Default)]
struct Minute {
    number: u64,
    worst: Duration,
}

#[derive(Debug)]
struct Record {
    began: Instant,
    minutes: [Minute; WINDOW_MINUTES as usize],
}

/// Watches the runtime it was started on until it is dropped.
#[derive(Debug, Clone)]
pub struct StallMonitor {
    record: Arc<Mutex<Record>>,
}

impl StallMonitor {
    /// Starts watching the current runtime. Must be called inside one.
    pub fn spawn() -> Self {
        let record = Arc::new(Mutex::new(Record {
            began: Instant::now(),
            minutes: [Minute::default(); WINDOW_MINUTES as usize],
        }));
        let watching = Arc::downgrade(&record);
        tokio::spawn(async move {
            loop {
                let due = Instant::now() + TICK;
                tokio::time::sleep_until(due).await;
                // The monitor ends with its last handle instead of watching a runtime nobody asks about.
                let Some(record) = watching.upgrade() else {
                    return;
                };
                let late = due.elapsed().saturating_sub(TIMER_GRANULARITY);
                record_late(&record, late);
            }
        });
        Self { record }
    }

    /// The longest the workers stalled in the last hour.
    pub fn worst_in_last_hour(&self) -> Duration {
        let record = self.record.lock().unwrap_or_else(PoisonError::into_inner);
        let now = minute_of(&record);
        record
            .minutes
            .iter()
            .filter(|minute| now.saturating_sub(minute.number) < WINDOW_MINUTES)
            .map(|minute| minute.worst)
            .max()
            .unwrap_or_default()
    }
}

fn minute_of(record: &Record) -> u64 {
    record.began.elapsed().as_secs() / 60
}

fn record_late(record: &Mutex<Record>, late: Duration) {
    let mut record = record.lock().unwrap_or_else(PoisonError::into_inner);
    let number = minute_of(&record);
    let slot = &mut record.minutes[(number % WINDOW_MINUTES) as usize];
    if slot.number != number {
        *slot = Minute {
            number,
            worst: Duration::ZERO,
        };
    }
    slot.worst = slot.worst.max(late);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test(flavor = "current_thread")]
    async fn a_task_that_hogs_the_worker_shows_as_a_stall() {
        let monitor = StallMonitor::spawn();
        tokio::time::sleep(Duration::from_millis(30)).await;
        std::thread::sleep(Duration::from_millis(60));
        tokio::time::sleep(Duration::from_millis(30)).await;
        assert!(monitor.worst_in_last_hour() >= Duration::from_millis(40));
    }

    #[tokio::test(flavor = "current_thread")]
    async fn the_same_work_on_the_blocking_pool_leaves_the_worker_free() {
        let monitor = StallMonitor::spawn();
        tokio::time::sleep(Duration::from_millis(30)).await;
        tokio::task::spawn_blocking(|| std::thread::sleep(Duration::from_millis(60)))
            .await
            .expect("joined");
        tokio::time::sleep(Duration::from_millis(30)).await;
        assert!(monitor.worst_in_last_hour() < Duration::from_millis(15));
    }
}
