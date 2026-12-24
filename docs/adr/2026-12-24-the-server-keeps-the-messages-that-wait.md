# The server keeps the messages that wait

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: 2026-12-23-a-busy-assistant-has-a-line, and the last point of 2026-12-22-conversation-branches (queued messages in the tab)

## Context
A message sent while four runs are going, or behind an answer still being written, waited in the browser tab. Closing the tab lost it.
The owner asked for it to survive that. Pausing and copying a whole conversation were asked for in the same breath, and both need to
know what still waits in it.

## Decision
- `agent_waiting_messages` holds a message that has not started: the request as it was sent, under the id its run will have. The
  conversation is made with the first one, so it is in the list at once ("waits its turn").
- One worker per server (`api/agent_waiting.rs`) starts them, oldest first, one per conversation, through the same `begin` as a
  message sent now. It looks when it is told to (a run ended, one was added, a conversation was resumed) and every few seconds, and
  leases a row before it starts it, so two servers do not start it twice.
- A page that shows a waiting message listens at `GET /admin/agent/waiting/{run}/line`, and follows the run when it is out. Nothing
  depends on somebody listening. At most eight wait.
- A start the server refuses for good (no model, over the budget) stays, with its reason, until the owner sends it again or takes it
  back.
- `agent_threads.paused_at` pauses a conversation: its live run holds at its next step and nothing that waits in it starts. Resume, or
  a message the owner sends there, lets it go on.
- A copy of a conversation (`POST /admin/agent/threads/{id}/copy`) is a new conversation whose last turn is the original's. It copies
  no turn: turns are linked by `after_run`, and `agent_turns_of(thread)` walks from its end and its own turns, wherever they are
  stored. When the original is deleted for good its shared turns go to a copy that still needs them.

## Why
- The older reason to keep the words in the tab was that a run should not start for a tab nobody looks at. The owner wants just that:
  to ask, close the lid and read the answer later. What such a run may do is unchanged, and a change that needs a yes waits in the
  inbox as before.
- Holding the request open until there is room was rejected again: it ties the message to one connection.
- Copying the turns was rejected: every run id would need a second row, and the journal, files and search are keyed by it.

## Consequences
- `agent_runtime::line` and `GET /admin/agent/line` are gone, and `lib/agent/queued.ts` with them.
- The server starts what waits after a restart, too.
