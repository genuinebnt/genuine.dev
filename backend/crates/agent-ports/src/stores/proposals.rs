//! Changes the assistant suggests and a person answers later.

use std::fmt;

use agent_core::RunId;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

use super::StoreFailed;
use crate::BoxFuture;

/// Identifies one proposal.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct ProposalId(pub Uuid);

impl fmt::Display for ProposalId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// How a proposal stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProposalState {
    /// It waits for an answer.
    Pending,
    /// The answer was yes. The change is being made, or was.
    Accepted,
    /// The answer was no.
    Rejected,
    /// The change can no longer be made; it can only be turned down.
    Stale,
}

impl ProposalState {
    /// The state as it is stored.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Accepted => "accepted",
            Self::Rejected => "rejected",
            Self::Stale => "stale",
        }
    }

    /// The state stored as `text`.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Pending, Self::Accepted, Self::Rejected, Self::Stale]
            .into_iter()
            .find(|state| state.as_str() == text)
    }
}

/// A change to suggest. What the words mean is the host's business; the store only compares them.
#[derive(Debug, Clone, PartialEq)]
pub struct NewProposal {
    /// The run that suggests it; none when it did not come from a run.
    pub run: Option<RunId>,
    /// Who suggests it, in the host's terms.
    pub source: String,
    /// What sort of change it is.
    pub kind: String,
    /// What it changes.
    pub target: String,
    /// The change itself.
    pub payload: Value,
    /// The version of the target it was written against.
    pub base_version: Option<Uuid>,
}

/// What saying yes came to.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Made {
    /// The host's record of the change, which can take it back.
    pub record: Option<Uuid>,
    /// The version of the target the change made.
    pub version: Option<Uuid>,
    /// What to tell the person when there is more to say than "done".
    pub note: Option<String>,
}

/// A stored proposal.
#[derive(Debug, Clone, PartialEq)]
pub struct Proposal {
    /// Which one.
    pub id: ProposalId,
    /// What was suggested.
    pub asked: NewProposal,
    /// How it stands.
    pub state: ProposalState,
    /// What came of it. Its note says why, when it went stale.
    pub made: Made,
    /// When it was left, in milliseconds since 1970.
    pub created_at_ms: u64,
    /// When it was answered.
    pub decided_at_ms: Option<u64>,
}

impl Proposal {
    /// Whether saying yes is over and done: it names what it saved, or says why there was nothing to save.
    pub fn is_made(&self) -> bool {
        self.state == ProposalState::Accepted && self.made != Made::default()
    }
}

/// Which proposals to list; what is left out does not narrow the list.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ProposalFilter {
    /// Only those in one of these states; any state when empty.
    pub states: Vec<ProposalState>,
    /// Only those of this kind.
    pub kind: Option<String>,
    /// Only those that change this.
    pub target: Option<String>,
    /// Only those suggested by one of these runs.
    pub runs: Option<Vec<RunId>>,
    /// Only those answered at this time or later, in milliseconds since 1970.
    pub decided_since_ms: Option<u64>,
    /// At most this many.
    pub limit: Option<u32>,
}

impl ProposalFilter {
    /// Those that wait for an answer.
    pub fn pending() -> Self {
        Self {
            states: vec![ProposalState::Pending],
            ..Self::default()
        }
    }
}

/// Where proposals wait.
pub trait ProposalStore: Send + Sync {
    /// Keeps a proposal. `None`, keeping nothing, when `most` already wait.
    fn leave<'a>(
        &'a self,
        proposal: NewProposal,
        most: Option<u32>,
    ) -> BoxFuture<'a, Result<Option<Proposal>, StoreFailed>>;

    /// One proposal, whatever its state.
    fn get(&self, id: ProposalId) -> BoxFuture<'_, Result<Option<Proposal>, StoreFailed>>;

    /// The proposals `filter` lets through, newest first.
    fn list<'a>(
        &'a self,
        filter: &'a ProposalFilter,
    ) -> BoxFuture<'a, Result<Vec<Proposal>, StoreFailed>>;

    /// Says yes to a pending proposal. True for the one caller that gets to make the change, however many press at once.
    fn claim(&self, id: ProposalId) -> BoxFuture<'_, Result<bool, StoreFailed>>;

    /// Records what a claimed proposal came to.
    fn made(&self, id: ProposalId, made: Made) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// A claimed proposal could not be made, for good: it goes stale with the reason.
    fn went_stale<'a>(
        &'a self,
        id: ProposalId,
        reason: &'a str,
    ) -> BoxFuture<'a, Result<(), StoreFailed>>;

    /// A claimed proposal could not be made just now: it waits again. Nothing happens to one that was made.
    fn release(&self, id: ProposalId) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// Says no; saying it again changes nothing. False when it was accepted, or there is no such proposal.
    fn reject(&self, id: ProposalId) -> BoxFuture<'_, Result<bool, StoreFailed>>;
}
