use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, MutexGuard};

use agent_ports::stores::{CallOutcome, ModelCall, Spending, StoreFailed, UsageStore};
use agent_ports::{BoxFuture, Clock};
use uuid::Uuid;

/// A request, when it was written down and whether anything came of it.
#[derive(Debug, Clone, PartialEq)]
pub struct RecordedCall {
    /// What was written down.
    pub call: ModelCall,
    /// When, by the store's clock.
    pub at_ms: u64,
    /// Whether anything came of it; none when nobody said.
    pub useful: Option<bool>,
}

/// Requests in memory (see [`crate::conformance::usage_store_conformance`]).
pub struct InMemoryUsage {
    clock: Arc<dyn Clock>,
    kept: Mutex<Vec<RecordedCall>>,
}

impl InMemoryUsage {
    /// An empty store that takes the time from `clock`, which must count from 1970 for a day or a month to mean anything.
    pub fn new(clock: Arc<dyn Clock>) -> Self {
        Self {
            clock,
            kept: Mutex::default(),
        }
    }

    /// Everything written down, the oldest first.
    pub fn calls(&self) -> Result<Vec<RecordedCall>, StoreFailed> {
        Ok(self.kept()?.clone())
    }

    fn kept(&self) -> Result<MutexGuard<'_, Vec<RecordedCall>>, StoreFailed> {
        self.kept
            .lock()
            .map_err(|_| StoreFailed("a change of this store panicked".to_owned()))
    }
}

impl UsageStore for InMemoryUsage {
    fn record(&self, call: ModelCall) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let at_ms = self.clock.now_ms();
            self.kept()?.push(RecordedCall {
                call,
                at_ms,
                useful: None,
            });
            Ok(())
        })
    }

    fn judge(&self, action: Uuid, useful: bool) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            for one in self.kept()?.iter_mut() {
                if one.call.action == Some(action) {
                    one.useful = Some(useful);
                }
            }
            Ok(())
        })
    }

    fn since(
        &self,
        from_ms: u64,
    ) -> BoxFuture<'_, Result<BTreeMap<String, Spending>, StoreFailed>> {
        Box::pin(async move {
            let mut spent: BTreeMap<String, Spending> = BTreeMap::new();
            for one in self.kept()?.iter().filter(|one| one.at_ms >= from_ms) {
                let call = &one.call;
                let purpose = spent.entry(call.purpose.clone()).or_default();
                let this = Spending {
                    calls: 1,
                    answered: u64::from(call.outcome == CallOutcome::Ok),
                    input_tokens: call.input_tokens,
                    output_tokens: call.output_tokens,
                    cost_usd: call.cost_usd.unwrap_or_default(),
                };
                *purpose = [*purpose, this].into_iter().sum();
            }
            Ok(spent)
        })
    }

    fn forget(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let held = kept.len();
            kept.retain(|one| one.at_ms >= before_ms);
            Ok((held - kept.len()) as u64)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{FakeClock, conformance};

    #[tokio::test]
    async fn usage_in_memory_passes_the_conformance_suite() {
        let clock = FakeClock::new(1_000);
        let store = InMemoryUsage::new(Arc::new(clock));
        conformance::usage_store_conformance(&store, ["chat", "search"]).await;
        let calls = store.calls().expect("calls");
        assert!(calls.is_empty(), "everything was forgotten at the end");
    }
}
