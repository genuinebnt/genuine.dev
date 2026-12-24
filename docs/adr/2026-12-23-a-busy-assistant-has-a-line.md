# A busy assistant has a line, and the words wait in the tab

- Date: 2026-12-23
- Status: ⛔ superseded by 2026-12-24-the-server-keeps-the-messages-that-wait

## Context
The owner's hub works on four runs at once and refuses the next (ADR-207b). The refusal lost nothing, but the owner had to watch for
an end and send the message again.

## Decision
- `agent_runtime::line::Line` holds the order of who waits, one per hub. A place in it is a guard: dropping it gives it up.
- `GET /admin/agent/line` takes a place for as long as the page listens and says how many are before it, how many runs are going,
  and `go` when it is first and the hub has room. The page then sends the message as any other, through the same admission.
- The message itself stays in the tab (`lib/agent/queued.ts`), as one queued behind a run does. At most eight may wait.

## Why
- A start held open on the server until there is room would tie the message to one request: no place to show, a lost message when the
  connection breaks, and a run that starts for a tab nobody looks at.
- `go` is an invitation, not a reservation. When something else took the place in between, the start is refused and the page joins again.

## Consequences
- A closed tab leaves the line at once, because its connection ends.
- The line is in memory, like the hub: a restart ends every stream, and each page joins again.
