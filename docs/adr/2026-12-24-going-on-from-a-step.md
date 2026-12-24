# Going on from a step is a new run with a copy of the log

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
A run that failed at its ninth step could only be asked again from the first, paying for the eight that went well. AGENT-PLAN §15 asks
for a branch from any step and §56 for a retry of one step and a resume from where a run stopped.

## Decision
- A run is its log, so a new run whose log begins with a copy of the old one up to a step stands where the old one stood
  (`infra::agent::fork`). The reducer and the driver need no new case: it is the path a restart takes.
- `POST /admin/agent/runs/{id}/fork` names the conversation it is asked in (a copied one shows
  answers of the one it was copied from) and takes `after` a call (the model is asked again from there), `again` a call (that call
  is made again) or `stop` (what failed is taken again).
- The new run is another version of the same turn, as an edited question is. The old answer stays and can be paged back to.
- A call that changes something and has no result may or may not have happened. The copy is then cut before the model asked for it,
  so the model decides again instead of the call being repeated.
- Results that were kept aside (`agent_artifacts`) are copied with new ids and the copied log points at the copies.
- It keeps the mode and the standing choices of the old run.
- The steps are picked on the run card in the conversation, where they are already listed.

## Why
- Taking the old run up again would change a finished run, its cost and its ending, which the AI log, saved tests and Undo point at.
- A new run that is told in words what was done would pay for the reading again and could get it wrong.

## Consequences
- After 30 days, or when the owner deletes run details, the steps are gone and the answer is asked for afresh.
- What the first run spent is not counted again, but the copied usage counts towards the new run's own limits.
