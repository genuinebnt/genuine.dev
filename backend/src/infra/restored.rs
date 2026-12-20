//! How putting data back as a journaled change left it ended (docs/AGENT-PLAN.md §56).

/// How a restore ended.
#[derive(Debug, PartialEq, Eq)]
pub enum Restored {
    Done,
    /// The data is not as the change left it; nothing was written.
    Changed(String),
}
