# Failure clusters

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Runs that fail are visible one at a time. The owner cannot see that the same thing keeps going wrong, and a bug fixed once has no test to keep it fixed. The plan (§63 H3) asks for failed runs grouped by cause, each pattern proposing a regression case.

## Decision
The run records its cause when it ends, in `agent_runs.cause`, taken from the state the run machine reached. A detector groups the owner's runs of the last 30 days by cause; three or more is a pattern. Each pattern drafts one `agent_eval_cases` row from the owner's newest question that ended that way. The owner keeps or dismisses it. Nothing runs a case yet.

## Why
- Writing the cause at the end costs nothing and is exact; working it out later from the step log would mean replaying the state machine with the right configuration for every run.
- A small fixed list (provider fault, refusal, limit, tool errors, stall, gave up) reads at a glance and needs no model. The first part of the key is the family.
- One case per cause stops a growing cluster from drafting dozens; a dismissal stays dismissed.
- Guests' runs are left out of the cases: their questions are text a stranger wrote and must not become a test the owner did not write.
- Rejected: a model classifying runs from their text (cost, and it would read outside text), and a case per failed run (noise).
