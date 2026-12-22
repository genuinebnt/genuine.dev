# The words of a block's cards are typed on the drawn block

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A `:::grid` looks like cards but was edited as source, so a typo in a card's title meant finding it between colons. Settings
moved to the panel (ADR 2026-12-22-block-settings-in-one-place) and code to a window (ADR 2026-12-22-code-window); words were left.

## Decision
- The source stays the only stored form. `lib/editor/cardWords.ts` reads it into cards and words, and a change rewrites only
  the lines of the card that changed. What a card cannot hold (a bar in a line with bars, a fence) is replaced as it is written.
- The site's renderer still draws the block. `lib/editor/cardDrawing.ts` finds each word in the drawn HTML and puts it in an
  element that can be typed in. When the drawn cards do not match the ones read, the block is only shown.
- `CardWords` patches the other words while one is typed in, so the caret and a phone's keyboard stay. A focused word shows
  its Markdown (`**bold**`), as those signs are part of what is written.
- Dragging (`useCardOrder`) really changes the order of the cards on the page while it lasts, so cards of any size land where
  they will stand. The order is written once, on drop.

- A timeline and a matrix can also be asked about part by part (ADR 2026-12-22-ask-by-line). A tap types in them; ✦ beside the
  grip, or the bar's Ask, opens the ask box, and while it is open a tap points at a part. Charts and drawings are not typed in, so
  there a tap still asks.

## Why
- Rejected: a ProseMirror node for each card. The document would hold nine more kinds of node, each with its own way back to
  Markdown, next to a renderer that already draws them; what the editor shows could then differ from the site.
- Rejected: a form over the block. It is what the source box was, with labels.
