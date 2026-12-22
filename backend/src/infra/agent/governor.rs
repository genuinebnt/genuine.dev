//! What every assistant run shares so the host stays responsive (docs/AGENT-PLAN.md §37.2): the limit on model calls in
//! flight, the owner's typing, and the log of what was refused or held back on purpose, which the Capacity page shows.

use std::sync::Arc;

use agent_runtime::activity::OwnerActivity;
use agent_runtime::breaker::Breakers;
use agent_runtime::capacity::DecisionLog;
use agent_runtime::limit::{LimitConfig, ModelLimit};

/// One per process. Cheap to share: every part is already behind an `Arc` or is one.
pub struct Governor {
    decisions: DecisionLog,
    activity: Arc<OwnerActivity>,
    model_limit: Arc<ModelLimit>,
    breakers: Arc<Breakers>,
}

impl Governor {
    /// A governor whose model limit starts at the default and finds its own level.
    pub fn new() -> Self {
        let decisions = DecisionLog::new();
        Self {
            activity: Arc::new(OwnerActivity::new(decisions.clone())),
            model_limit: Arc::new(ModelLimit::new(LimitConfig::default(), decisions.clone())),
            breakers: Arc::default(),
            decisions,
        }
    }

    /// What was refused or held back, newest last.
    pub fn decisions(&self) -> &DecisionLog {
        &self.decisions
    }

    /// Whether the owner is typing; background runs hold still while they are.
    pub fn activity(&self) -> &Arc<OwnerActivity> {
        &self.activity
    }

    /// The circuit of each model route, so what one run finds out about a failing provider holds for the others.
    pub fn breakers(&self) -> &Arc<Breakers> {
        &self.breakers
    }

    /// The limit on model calls in flight, shared by every run.
    pub fn model_limit(&self) -> &Arc<ModelLimit> {
        &self.model_limit
    }
}

impl Default for Governor {
    fn default() -> Self {
        Self::new()
    }
}
