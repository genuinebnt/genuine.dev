//! The stores of `agent_ports::stores`, held in memory: for tests, and for a host that has set nothing up yet. What they hold
//! is gone when the process stops.

mod conversations;
mod memories;
mod pages;
mod proposals;
mod usage;

pub use conversations::InMemoryConversations;
pub use memories::InMemoryMemories;
pub use pages::{InMemoryPages, IndexedPiece};
pub use proposals::InMemoryProposals;
pub use usage::{InMemoryUsage, RecordedCall};
