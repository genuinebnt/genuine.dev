//! The stores of `agent_ports::stores`, held in memory: for tests, and for a host that has set nothing up yet. What they hold
//! is gone when the process stops.

mod proposals;

pub use proposals::InMemoryProposals;
