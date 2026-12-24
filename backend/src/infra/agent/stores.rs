//! Where the assistant keeps what it keeps (docs/AGENT-PLAN.md §71.1). The rest of the app reaches each store through its trait in
//! `agent_ports::stores`, so what holds it is chosen here and nowhere else.

use std::sync::Arc;

use agent_ports::stores::{PageIndex, ProposalStore};
use agent_store_postgres::PgProposals;
use sqlx::PgPool;

use crate::infra::page_index::PgPageIndex;

/// One of each store.
#[derive(Clone)]
pub struct Stores {
    /// Changes that wait for the owner's answer.
    pub proposals: Arc<dyn ProposalStore>,
    /// The site's pages, to look things up in.
    pub pages: Arc<dyn PageIndex>,
}

impl Stores {
    /// Every store in this app's database, reached through `pool`.
    pub fn postgres(pool: &PgPool) -> Self {
        Self {
            proposals: Arc::new(PgProposals::new(pool.clone())),
            pages: Arc::new(PgPageIndex::new(pool.clone())),
        }
    }
}
