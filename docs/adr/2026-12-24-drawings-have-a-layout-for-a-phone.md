# A drawing may bring a layout for a phone

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (extends 2026-12-22-drawings-keep-their-recipe to drawings made by hand)

## Context
`:::flow` is drawn by the renderer for a wide and a narrow column. A hand-drawn `:::diagram`, and each step of a `:::diagram-sequence`,
is one SVG, usually 640 across. On a phone it was either scrolled sideways, so a step was never seen whole, or its text was about 6px.
The owner asked for drawings of both answers first and chose to have them drawn again ("Build both", 2026-12-24).

## Decision
- The author writes a second `<svg data-for="phone">` after the first, with a `viewBox` of 400 or less across. Both are in the page
  (`.fig-wide`, `.fig-tall`), and the width of the column, not of the window, picks one (`@container drawn`, 559px, as `:::flow`).
- The narrow one is always seen whole: it follows the column down to text of 9.5px, and a larger text size does not make it scroll.
- The wide drawing stays the one that tools read and change (`svg::first_drawing`); books take the narrow one, as they do for `:::flow`.
- A player shows one kind in all its steps, so a sequence in which only some steps have a phone drawing is reported.
- An arrowhead that borrows the colour of its line is written once for each colour when it is published, because Safari does not draw
  `context-stroke`. The author's text keeps the short form.
- A sample post that nobody has written in gets the text of a new build, whichever part of the seed made it.

## Why
- **Laying a drawing out again by machine** works for boxes and arrows, which is what `:::flow` is for. In a chart, a memory page or a
  message sequence the places mean something, and only the author knows what may move.
- **Turning the drawing on its side** needs the reader to turn the phone for each figure. The larger view does that for drawings that
  have no phone layout.
- **Two files, or two blocks,** would let the two drift apart in the article's text; side by side they are changed together.
