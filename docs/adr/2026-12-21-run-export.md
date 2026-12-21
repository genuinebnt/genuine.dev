# A run is exported as a scrubbed copy named by its content

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §63 H7 wants a finished run shown to readers in a post. A post must never point at a run's own log: the log is the owner's, it changes while the run goes, it holds working notes and memory lookups, and it is pruned.

## Decision
The owner exports a run and gets a hash. The copy is built from the log by `run_snapshots::snapshot_of`: asked, model steps (words, tool names, tokens, cost), tool results (name, ok, whether the text was written by outsiders). The run's notes and memory calls are dropped, tool arguments and results are never copied, the provider keys are masked, and a copy is cut at 200 steps. It is stored in `agent_run_snapshots` under the SHA-256 of its JSON, so exporting the same run again is the same copy, and read through a public route with an immutable cache header.

## Why
- A reader of a post needs the shape of a run, not what the admin pages said to it; leaving results out is the safe default and can be widened later by a new `version`.
- Content addressing means a post that names a hash can never show something other than what the owner exported.
- Rejected: pointing a post at a run id (mutable, private, pruned); copying tool results (private text, size).
