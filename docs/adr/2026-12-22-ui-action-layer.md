# One action registry for the editor; the assistant gets tools for looking and for preferences only

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none (amends 197, whose registry moves to `frontend/lib/actions`, and 074, whose `editor-command` event is gone)

## Context
The editor's operations were spread over click handlers, a key handler and two window events (`editor-command`, `editor-insert`), so
there was no list of what a person can do, and each thing the assistant was to drive would have needed its own code (§31).

## Decision
- `frontend/lib/actions` holds every editor action: id, tier (T0 view, T1 draft edit, T2 preference of this browser, T3 publish-class),
  input schema, `enabled` and `run`. Buttons, workspace keys, ⌘K and the assistant run the same action. The components register what
  the actions act on (the open editor, the page). The two window events and `editor-link` are removed.
- The `ui` domain contract is generated from the actions that carry an assistant tool; a test fails when the committed file is stale.
- Only T0 and T2 actions may carry a tool: the type does not allow one on T1 or T3, the dispatcher refuses them, and a backend test
  holds every browser-bound tool to those tiers. A T2 change the assistant makes is said in a toast with Undo.
- T1 (formatting, blocks, find and replace, fields) has no browser tool. The assistant changes a draft through the server's `docs.*`
  tools, which write the action journal, so Undo and Undo run cover them.

- A run's first save of a draft also records the text it is about to replace as a revision, when history does not already hold it, so
  there is always a pre-run state to go back to.

## Why
A browser-run draft edit would be a second path to the same change with no journal row: "What changed", Undo run and the revision's
run id would all miss it (§56). Rejected: browser T1 tools behind an Allow card (still unjournaled); one generic "run any action" tool
(the model would be offered publish-class ids and the policy would have to read arguments to refuse them). Giving the assistant live
T1 edits needs a way to journal a browser-made save first.
