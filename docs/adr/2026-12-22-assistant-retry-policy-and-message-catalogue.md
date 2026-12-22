# Assistant retry policy and message catalogue

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §56 names four retry layers and a catalogue of messages; §59 (D2) asks for a ceiling across the layers, because
retries in separate layers multiply.

## Decision
- A route's model chain (`agent-runtime/router.rs`) gives each link that has another behind it one more try for a transient
  failure, then moves on. A rate limit or a refused key moves on at once. The driver tries the whole route once more only when
  the chain did not.
- `agent-runtime/breaker.rs` opens a route's circuit after five failures in a minute, for 30 seconds, then lets one call probe.
  A run with every circuit open waits at most 90 seconds. The circuits are held by the host's `Governor`, so runs share them.
- One step makes at most 10 calls to a model and one run at most 30. The counts are fields of `ModelFinished`, `ModelFailed` and
  `Run`.
- The driver retries a tool call only when the tool is a read (`Idempotency::Natural`) and the failure is `Unavailable`, or a
  `Timeout` of a tool whose limit is 30 seconds or less.
- A tool that fails the same way three times in a run stops it (`StopReason::RepeatedFailure`).
- A wait is a frame of its own (`Frame::Waiting`, contract 0.11.0); the screen words it.
- Every message about a failure is an entry of `frontend/lib/agent/messages.ts`. The server sends classes and rules, not
  sentences.

## Why
- §56 lets a ledgered effect be retried. It is not: no tool passes the driver's idempotency key down to its own write, so a
  write whose answer was lost could be made twice. Effects can join when their writes take that key.
- A rate limit keeps its four retries (five tries), though §56 says three: free-tier keys answer 429 with a short "retry
  after", and giving up at three failed runs that would have finished.
- "The same failure" counts tool, error class and message, not consecutive calls, because the model reads each error and may
  call other things in between.
- The words are in the browser so they can change without a server release and be tested in one place. Rejected: sentences
  made by the server, which would give each failure two authors.
