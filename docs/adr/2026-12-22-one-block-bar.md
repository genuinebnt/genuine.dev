# One bar per block in the editor

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A selected `:::` block drew two bars over each other: the assistant's (Change variant, Turn into, Fix its arguments) and
the block's own (name, Edit source, ⌫). The name showed again on a tag under them, ⌫ read as "close", neither bar had Ask,
and a deleted block left no sign of how to get it back.

## Decision
- `BlockBar` is the only bar over a block, for every kind: name, ✦ Ask, Edit source, Turn into, "⋯", then Delete set apart.
  `lib/editor/blockBar.ts` decides which block has it. Selected words keep their own tooltip and never show both.
- `AskList` is what can be asked, shared by the phone's selection sheet and the bar, so the two cannot drift.
- Which block shows its source is editor state (`extensions/sourceView.ts`), since the button and the box are in different
  React trees. ✕ always means close.
- `editor.deleteBlock` is the one way a control deletes a block, and it always offers Undo.
- The bar stays in view while a tall block is scrolled, except over code and code projects, whose own controls are there.

## Why
- One component positioned by the canvas serves blocks with and without a view of their own (tables, images, quotes).
- Undo is offered instead of asking first: the step is reversible, so a question would only slow it down.
- Rejected: adding Ask to the block's own bar and moving the assistant's bar aside. Two bars still compete for one edge,
  and they do not both fit on a phone.
