//! What an assistant keeps besides the log of its runs, one trait per kind of thing (plan §71.1). A host picks a version of
//! each: `agent-testkit` holds everything in memory, `agent-store-postgres` in tables, and `agent-testkit::conformance`
//! has the cases any other version must pass too.

mod pages;
mod proposals;

pub use pages::{NearPiece, PageIndex, PageScope, StoredPage};
pub use proposals::{
    Made, NewProposal, Proposal, ProposalFilter, ProposalId, ProposalState, ProposalStore,
};

/// A store could not be read or written.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("the store failed: {0}")]
pub struct StoreFailed(pub String);
