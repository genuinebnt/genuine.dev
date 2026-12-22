# Everything that waits on the draft lives in one mapped store, and rejecting is a step of the editor's history

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the drop rule of ADR 202 (a staged row is no longer dropped just because its card left the screen)

## Context

Suggestions, staged edits and pending answers each kept their own positions and rules. Showing a new suggestion replaced the
whole list, a watcher deleted from the server every staged edit whose card had gone, one Esc rejected for good, and an answer
was checked against the draft as it was when it arrived, not when it was asked for.

## Decision

The `aiSuggestion` plugin state is the only store, and it maps every position it holds through every transaction.

- Proposals are added and removed one by one: `putRewrites`, `removeRewrites(ids)`. A newer one over the same words takes the
  older one's place. The waiting ones are `aiSuggestion(state).rewrites`, the rejected ones `.rejected`.
- `rejectRewrite` and Reject all add a `RejectStep`, a ProseMirror step that changes no text. So ⌘Z and redo reach a rejection,
  and `restoreRewrite(id)` brings one back out of order.
- A staged edit leaves the server only when rejected (staged again if that is undone) or applied and then saved.
- Code that waits for a model holds its range with `trackRange` and asks where it is when the answer comes. A card whose
  paragraph is split stays on the first half, and has the whole again if the halves are joined.

## Why

One place that maps positions removes the separate "is this still the same text?" checks, which were wrong in different ways.
A history step was chosen over a private undo stack because a private one cannot be ordered against the typing around it, and the
toolbar's undo button would not see it. Deleting a rejected staged edit at once, and staging it again on undo, keeps the server
saying what the screen says; holding the delete back until the page closes could lose the rejection.
