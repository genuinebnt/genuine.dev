# A proposal can be stored and answered later

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
A proposal was only ever an Allow card inside a waiting run: the inbox read it from the run log ("nothing is stored twice"). A background routine, which has nobody to answer, or an outside client with no run at all, had nowhere to leave one, and the plan (§7) names an `agent_proposals` table for it.

## Decision
- `agent_proposals` holds proposals that are not waiting inside a run. Chat runs that ask with a card still do not write to it.
- One verb stores one: `docs.propose_replace_text`, T1, no card, returns at once. The routes are the contract for outside clients.
- Accepting is the chat's own change: `docs_pack::change_draft`, so validation, journal, Undo, staging for live posts and the audit log are the same. The revision the save created is read back from the journal row and kept on the proposal.
- An outside client's change is attributed to the proposal's id where a run id is needed.

## Why
A second way to apply a change would have needed its own journal and its own staging; reusing the save keeps one place that can be wrong. Claiming the proposal before the save makes a double press safe, and a failed save puts it back to waiting. Rejected: storing every card as a proposal too (the log already is the record, and a second copy can disagree); one table per kind (kinds are few and share everything but the payload).
