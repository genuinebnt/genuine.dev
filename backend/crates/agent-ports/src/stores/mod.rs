//! What an assistant keeps besides the log of its runs, one trait per kind of thing (plan §71.1). A host picks a version of
//! each: `agent-testkit` holds everything in memory, `agent-store-postgres` in tables, and `agent-testkit::conformance`
//! has the cases any other version must pass too.

mod conversations;
mod memories;
mod pages;
mod proposals;
mod usage;

pub use conversations::{
    About, Clearing, Conversation, ConversationChange, ConversationFilter, ConversationId,
    ConversationStore, DueClearing, FoundTurn, Listed, NewTurn, RepliesTo, Shelf, Subject, Summary,
    Turn, TurnEnd, TurnFilter, TurnMark, TurnSearch, TurnState, Wanted, newest_after, versions,
    way_to,
};
pub use memories::{
    AboutFilter, Added, Changed, Likeness, Memory, MemoryChange, MemoryFilter, MemoryId,
    MemorySearch, MemoryState, MemoryStore, NewMemory, Recall,
};
pub use pages::{NearPiece, PageIndex, PageScope, StoredPage};
pub use proposals::{
    Made, NewProposal, Proposal, ProposalFilter, ProposalId, ProposalState, ProposalStore,
};
pub use usage::{CallOutcome, ModelCall, Spending, UsageStore};

/// A store could not be read or written.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("the store failed: {0}")]
pub struct StoreFailed(pub String);
