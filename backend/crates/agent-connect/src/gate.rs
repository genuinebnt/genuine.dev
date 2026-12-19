//! What bounds a connector: calls at once and calls a minute, so a loop in a model's plan cannot hammer someone's server.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use tokio::sync::{OwnedSemaphorePermit, Semaphore};

const WINDOW: Duration = Duration::from_secs(60);

pub(crate) struct Gate {
    slots: Arc<Semaphore>,
    per_minute: usize,
    recent: Mutex<VecDeque<Instant>>,
}

impl Gate {
    pub(crate) fn new(max_concurrent: u32, per_minute: u32) -> Self {
        Self {
            slots: Arc::new(Semaphore::new(max_concurrent.max(1) as usize)),
            per_minute: per_minute.max(1) as usize,
            recent: Mutex::new(VecDeque::new()),
        }
    }

    /// A place for one call, waiting at most `wait` for one to free up. The permit is held for the call.
    pub(crate) async fn enter(&self, wait: Duration) -> Result<OwnedSemaphorePermit, String> {
        let permit = tokio::time::timeout(wait, self.slots.clone().acquire_owned())
            .await
            .map_err(|_| "the server is busy with other calls; try again shortly".to_owned())?
            .map_err(|_| "the connector is closed".to_owned())?;
        let now = Instant::now();
        let mut recent = self.recent.lock().unwrap_or_else(PoisonError::into_inner);
        while recent
            .front()
            .is_some_and(|started| now.duration_since(*started) >= WINDOW)
        {
            recent.pop_front();
        }
        if recent.len() >= self.per_minute {
            return Err(format!(
                "this connector is limited to {} calls a minute and has used them",
                self.per_minute
            ));
        }
        recent.push_back(now);
        Ok(permit)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn the_minute_budget_runs_out_and_a_slot_frees_when_a_call_ends() {
        let gate = Gate::new(2, 3);
        let first = gate.enter(Duration::from_millis(10)).await.expect("one");
        let _second = gate.enter(Duration::from_millis(10)).await.expect("two");
        assert!(
            gate.enter(Duration::from_millis(10)).await.is_err(),
            "no third slot"
        );
        drop(first);
        let _third = gate.enter(Duration::from_millis(10)).await.expect("three");
        let refused = gate.enter(Duration::from_millis(10)).await;
        assert!(refused.is_err());
    }
}
