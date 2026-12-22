## A block's code in a large window with a live preview
- Diagrams and every other `:::` block can be edited in a window over the page: numbered, coloured code on the left, the
  block as readers see it on the right, with a divider to drag and a Desktop or Phone width (ADR 2026-12-22-code-window).
  It opens from ⤢ on the source box, or ⌘⇧E on a selected block.
- Ordinary code blocks get the same window (⤢ in their header), with language, line numbers, wrap, highlighted lines and
  the ✦ code actions.
- The drawing stays up while the code is broken, and the footer names the problem and its line. In a Mermaid diagram the
  box being written is lit, and clicking a box goes to its line.
- On a phone the window covers the screen, with Code and Preview as two views; "Edit source" opens it directly.
- The bar over a block stays on one row on a tablet: Delete is its red bin there, as on a phone, and the block's name is
  what shortens when the page is narrow.
- The layout check no longer reports a control in a fixed window as cut off by the page behind it.
