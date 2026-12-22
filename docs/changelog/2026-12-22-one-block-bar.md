## One bar per block in the editor
- A selected block has one bar instead of two that overlapped: its name, ✦ Ask, Edit source, Turn into, "⋯" and Delete.
  Every kind of block gets it, on desktop and phone (ADR 2026-12-22-one-block-bar). The name tag that repeated under it is gone.
- ✦ Ask is on every block with something to ask about; before, a selected `:::` block had no Ask at all. ⌘J opens it. With no
  model set up it is greyed out and says why.
- ✕ now only ever closes the source box. Delete is a red bin set apart, and deleting a block shows "deleted · Undo"
  wherever it is deleted from (bar, block menu, Block tab).
- On a phone the bar also gives Move, Duplicate, Turn into and Delete, which a phone had no way to reach.
- Removed: `BlockActions.tsx`, the callout's and directive's own bars, the code project's ⌫ button.
