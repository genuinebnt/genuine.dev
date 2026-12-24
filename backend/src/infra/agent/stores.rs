//! Where the assistant keeps what it keeps (docs/AGENT-PLAN.md §71.1). The rest of the app reaches each store through its trait in
//! `agent_ports::stores`, so what holds it is chosen here and nowhere else.

use std::sync::Arc;

use agent_ports::stores::{
    ConversationStore, MemorySearch, MemoryStore, PageIndex, ProposalStore, TurnSearch,
};
use agent_store_postgres::{PgConversations, PgMemories, PgProposals};
use sqlx::PgPool;

use super::journal::JournalRecords;
use crate::infra::page_index::PgPageIndex;

/// One of each store.
#[derive(Clone)]
pub struct Stores {
    /// Changes that wait for the owner's answer.
    pub proposals: Arc<dyn ProposalStore>,
    /// What was asked and answered.
    pub conversations: Arc<dyn ConversationStore>,
    /// The same, to look things up in.
    pub turns: Arc<dyn TurnSearch>,
    /// What the owner asked to keep in mind. A change can carry a [`crate::app::ports::ChangeNote`] as its record.
    pub memories: Arc<dyn MemoryStore>,
    /// The same, to find by meaning.
    pub memory_search: Arc<dyn MemorySearch>,
    /// The site's pages, to look things up in.
    pub pages: Arc<dyn PageIndex>,
}

impl Stores {
    /// Every store in this app's database, reached through `pool`.
    pub fn postgres(pool: &PgPool) -> Self {
        let conversations = Arc::new(PgConversations::new(pool.clone()));
        let memories = Arc::new(PgMemories::with_records(
            pool.clone(),
            Arc::new(JournalRecords),
        ));
        Self {
            conversations: conversations.clone(),
            turns: conversations,
            memories: memories.clone(),
            memory_search: memories,
            proposals: Arc::new(PgProposals::new(pool.clone())),
            pages: Arc::new(PgPageIndex::new(pool.clone())),
        }
    }
}
