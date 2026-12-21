# A run start is deduplicated by a request key

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
A double tap, a retry after a dropped connection or a reconnect could start a second run and a second charge. Tools already carry keys (journal rows, undo keys); starts did not, so the client never retried a start.

## Decision
- The owner's start reads an optional `Idempotency-Key` header (1–100 characters). `agent_run_requests (owner_id, request_key) → run_id` is claimed with `insert … on conflict do nothing` before the run is built; the loser reattaches to the winner's run through the hub's replay (`watch(run, 0)`), or gets 409 when the run has ended.
- A start that errors releases the key, only if the same run holds it.
- Rows older than seven days are deleted when a key is claimed; no job is needed.
- A start without the header behaves as before.

## Why
One unique key per owner makes the race decided by the database, not by the process. Releasing on failure keeps a refused start (cap reached, bad model) retryable. Rejected: deduplicating by prompt text and time window (a deliberate second send of the same words would be swallowed) and an in-memory map (lost on restart, wrong with two processes).
