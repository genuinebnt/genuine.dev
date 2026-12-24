use std::sync::{Arc, Mutex, MutexGuard};

use agent_ports::stores::{
    Made, NewProposal, Proposal, ProposalFilter, ProposalId, ProposalState, ProposalStore,
    StoreFailed,
};
use agent_ports::{BoxFuture, Clock};
use uuid::Uuid;

/// Proposals in memory (see [`crate::conformance::proposal_store_conformance`]).
pub struct InMemoryProposals {
    clock: Arc<dyn Clock>,
    /// Oldest first.
    kept: Mutex<Vec<Proposal>>,
}

impl InMemoryProposals {
    /// An empty store that takes the time from `clock`, which must count from 1970 for the times to mean anything.
    pub fn new(clock: Arc<dyn Clock>) -> Self {
        Self {
            clock,
            kept: Mutex::default(),
        }
    }

    fn kept(&self) -> Result<MutexGuard<'_, Vec<Proposal>>, StoreFailed> {
        self.kept
            .lock()
            .map_err(|_| StoreFailed("lock poisoned".to_owned()))
    }

    /// Changes the proposal `id` when `may` says so of it; whether it did.
    fn change(
        &self,
        id: ProposalId,
        may: impl FnOnce(&Proposal) -> bool,
        change: impl FnOnce(&mut Proposal),
    ) -> Result<bool, StoreFailed> {
        let mut kept = self.kept()?;
        let found = kept.iter_mut().find(|proposal| proposal.id == id);
        Ok(match found.filter(|proposal| may(proposal)) {
            Some(proposal) => {
                change(proposal);
                true
            }
            None => false,
        })
    }
}

fn passes(filter: &ProposalFilter, proposal: &Proposal) -> bool {
    let asked = &proposal.asked;
    (filter.states.is_empty() || filter.states.contains(&proposal.state))
        && filter.kind.as_ref().is_none_or(|kind| kind == &asked.kind)
        && filter
            .target
            .as_ref()
            .is_none_or(|target| target == &asked.target)
        && filter
            .runs
            .as_ref()
            .is_none_or(|runs| asked.run.is_some_and(|run| runs.contains(&run)))
        && filter
            .decided_since_ms
            .is_none_or(|since| proposal.decided_at_ms.is_some_and(|at| at >= since))
}

impl ProposalStore for InMemoryProposals {
    fn leave<'a>(
        &'a self,
        proposal: NewProposal,
        most: Option<u32>,
    ) -> BoxFuture<'a, Result<Option<Proposal>, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let waiting = kept
                .iter()
                .filter(|proposal| proposal.state == ProposalState::Pending)
                .count();
            if most.is_some_and(|most| waiting >= most as usize) {
                return Ok(None);
            }
            let stored = Proposal {
                id: ProposalId(Uuid::from_u128(kept.len() as u128 + 1)),
                asked: proposal,
                state: ProposalState::Pending,
                made: Made::default(),
                created_at_ms: self.clock.now_ms(),
                decided_at_ms: None,
            };
            kept.push(stored.clone());
            Ok(Some(stored))
        })
    }

    fn get(&self, id: ProposalId) -> BoxFuture<'_, Result<Option<Proposal>, StoreFailed>> {
        Box::pin(async move {
            Ok(self
                .kept()?
                .iter()
                .find(|proposal| proposal.id == id)
                .cloned())
        })
    }

    fn list<'a>(
        &'a self,
        filter: &'a ProposalFilter,
    ) -> BoxFuture<'a, Result<Vec<Proposal>, StoreFailed>> {
        Box::pin(async move {
            Ok(self
                .kept()?
                .iter()
                .rev()
                .filter(|proposal| passes(filter, proposal))
                .take(filter.limit.map_or(usize::MAX, |limit| limit as usize))
                .cloned()
                .collect())
        })
    }

    fn claim(&self, id: ProposalId) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            self.change(
                id,
                |proposal| proposal.state == ProposalState::Pending,
                |proposal| {
                    proposal.state = ProposalState::Accepted;
                    proposal.decided_at_ms = Some(now);
                },
            )
        })
    }

    fn made(&self, id: ProposalId, made: Made) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            self.change(
                id,
                |proposal| proposal.state == ProposalState::Accepted,
                |proposal| proposal.made = made,
            )
            .map(|_| ())
        })
    }

    fn went_stale<'a>(
        &'a self,
        id: ProposalId,
        reason: &'a str,
    ) -> BoxFuture<'a, Result<(), StoreFailed>> {
        Box::pin(async move {
            self.change(
                id,
                |proposal| proposal.state == ProposalState::Accepted,
                |proposal| {
                    proposal.state = ProposalState::Stale;
                    proposal.made.note = Some(reason.to_owned());
                },
            )
            .map(|_| ())
        })
    }

    fn release(&self, id: ProposalId) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            self.change(
                id,
                |proposal| proposal.state == ProposalState::Accepted && !proposal.is_made(),
                |proposal| {
                    proposal.state = ProposalState::Pending;
                    proposal.decided_at_ms = None;
                },
            )
            .map(|_| ())
        })
    }

    fn reject(&self, id: ProposalId) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            self.change(
                id,
                |proposal| proposal.state != ProposalState::Accepted,
                |proposal| {
                    proposal.state = ProposalState::Rejected;
                    proposal.decided_at_ms.get_or_insert(now);
                },
            )
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{FakeClock, conformance};

    #[tokio::test]
    async fn proposals_in_memory_pass_the_conformance_suite() {
        let store = InMemoryProposals::new(Arc::new(FakeClock::new(1_000)));
        conformance::proposal_store_conformance(&store).await;
    }
}
