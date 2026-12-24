//! What every assistant run shares so the host stays responsive (docs/AGENT-PLAN.md §37.2): the limit on model calls in
//! flight, the owner's typing, the writer of the runs' steps, and the log of what was refused or held back on purpose, which the Capacity page shows.

use std::sync::Arc;

use agent_runtime::activity::OwnerActivity;
use agent_runtime::breaker::Breakers;
use agent_runtime::capacity::DecisionLog;
use agent_runtime::limit::{LimitConfig, ModelLimit};
use agent_store_postgres::GroupedRunStore;
use sqlx::PgPool;

use crate::infra::ai::warm::EarlyConnection;

/// One per process. Cheap to share: every part is already behind an `Arc` or is one.
pub struct Governor {
    decisions: DecisionLog,
    activity: Arc<OwnerActivity>,
    model_limit: Arc<ModelLimit>,
    breakers: Arc<Breakers>,
    run_log: Arc<GroupedRunStore>,
    early: EarlyConnection,
}

impl Governor {
    /// A governor whose model limit starts at the default and finds its own level, and whose runs are recorded through
    /// `pool`. Starts the writer, so it needs a tokio runtime.
    pub fn new(pool: PgPool) -> Self {
        let decisions = DecisionLog::new();
        Self {
            activity: Arc::new(OwnerActivity::new(decisions.clone())),
            model_limit: Arc::new(ModelLimit::new(LimitConfig::default(), decisions.clone())),
            breakers: Arc::default(),
            run_log: Arc::new(GroupedRunStore::start(pool)),
            early: EarlyConnection::default(),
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

    /// Where every run records its steps: one writer, so runs that are busy together share a write.
    pub fn run_log(&self) -> &Arc<GroupedRunStore> {
        &self.run_log
    }

    /// The connection to the provider that is opened while a question is still being typed.
    pub fn early_connection(&self) -> &EarlyConnection {
        &self.early
    }
}
