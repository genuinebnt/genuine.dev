# A theme dresses every framed block of an article, found by its frame

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-24-festival-small-things; in an article, ADR 2026-12-23-one-place-not-a-row's "the card stays plain" no longer holds)

## Context
The owner saw that some `:::` blocks wear the theme and some do not. The parts a theme dresses were a list of class names, and of an article's blocks it had three: `.cb`, `.aside` and `.svc-card`. Each block added since was plain in every theme. In a world, a card without room for its thing was plain as well, and a reader cannot see why.

## Decision
- `framedBlocks` (`frontend/lib/festival/blocks.ts`) walks an article and takes the outermost elements with an edge of their own (a border or a colour) that are at least 120 by 34. Each is a `card` like any other on the site, with `isBlock` set.
- Nothing inside a framed block is dressed by itself. A block without a frame (a quote, a formula, a drawing on the page) stays plain: nothing can lie on it. Chips and buttons are too small.
- A block always wears something. `dressed` (`costume.ts`) gives it the theme's thing for a bar where the card's own does not fit, because of words over it or another block close by (`placeFor` in `standing.ts`). `themes.test.ts` holds every theme to it.

## Why
A longer list of names would be right until the next block is added. Dressing only what an author wrote at the top level was rejected too: cards in a row and code in steps are inside holders without a frame. Outside articles a card without room still stays plain, as decided before.
