# A conversation is a tree of turns with one current end

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A conversation was a flat list of turns in the order they were asked. The owner wants to ask an earlier question again, change
it, or go on from an earlier answer, without losing what came after, and to see and remove what the assistant is given.

## Decision
- A turn says which turn it follows (`agent_thread_turns.after_run`) and a conversation says which turn it now ends at
  (`agent_threads.tip_run`). `POST /admin/agent/runs` takes `after` (go on from that turn) or `instead_of` (ask again in its
  place); without either the turn goes at the end. Showing another version only moves `tip_run`.
- Only the turns on the way to the end are read back, shown and given to the model. The SQL function `agent_turns_to(run)` walks
  that way. A summary of older turns counts only on a way that holds its last turn.
- Each turn keeps what was given with its question as sizes and names (`given`), never the words. The owner can leave out the
  style sheet, memories, earlier turns or what tools found, per conversation (`left_out`); the assistant's own rules cannot be
  left out and are not listed.
- Files follow the same way: the model is shown those of the last few turns leading to the question, not those of a way that was
  left. They leave with "This conversation".
- Words from outside mark the whole conversation (ADR 2026-12-22-outside-text-marks-the-run), the ways it left included. A draft
  started from an answer of a marked turn is kept as an imported one until it is published, and an idea from it holds only the
  owner's question; when it cannot be told, the answer counts as marked.
- (Replaced by 2026-12-24-the-server-keeps-the-messages-that-wait.) Queued messages are kept in the browser tab (`sessionStorage`), each with its conversation and place, so a reload does not
  lose them.

## Why
Two pointers keep every turn and need no copy. Copying the conversation at the branch was rejected: it doubles the turns, and
"version 2 of 3" would have to be found by comparing text. Forking a run in the middle of its steps (`fork_run`) is a different
thing and is not built: a turn is the smallest place to go on from.

The queue stays in the browser because a queued message belongs to the tab it was typed in; a server queue would send it with
nobody watching.
