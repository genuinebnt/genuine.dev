# Dragging over blocks touches the page only when a different block is caught

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: nothing (extends ADR 2026-12-23-loops-on-the-graphics-card)

## Context

The owner found selecting blocks with a rectangle not smooth enough. On a post of 175 blocks, half of all frames took longer than the 8.3 ms
a 120 Hz screen allows, also while the rectangle was still in the margin, and catching the first block took about 170 ms. Each frame drew a
React component again, read the position of every block and painted the page.

## Decision

- The rectangle is five one-pixel elements on a pane over the part of the page on screen, moved and stretched with `transform`
  (`lib/editor/rectangle.ts`). The pane also takes the pointer, so nothing under it reacts to being hovered.
- `BlockMarquee` measures the blocks when a drag begins and when the page changes size, never in a frame, and changes the selection only when
  the rectangle reaches other blocks.
- The editor's base styles are ours (`styles/_prosemirror.scss`, with Tiptap's `injectCSS` off). The browser's highlight is hidden through a
  custom property on the selected blocks alone.
- A rule with `:last-child` or the like further up names what it styles at the end. `lib/stylesheet.test.ts` checks it.

## Why

Tiptap's own sheet hides the highlight with `.ProseMirror-hideselection *`, and two table rules ended in `tr:last-child > *`. Both made the
browser restyle every element of the post, whenever a block was selected or anything appeared after the text.

Rejected: resizing one element on a layer of its own, which keeps the rounded corners but paints again for every size; and holding the
selection back until the pointer is released, which would leave the count and the tint behind the rectangle.
