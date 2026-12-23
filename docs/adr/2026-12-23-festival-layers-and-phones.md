# A box that moves brings its own layer for festival drawings

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (narrows ADR 2026-12-23-festival-drawings: the layers inside moving parts are now the page's own)

## Context
Festival drawings on a card scroll with the page. On a card in the header, a rail, a deck or a page under a finger they must move with that box instead. The script used to put a layer into any such box it found. When it did so before React had taken up a part of the page the server sent, React found an element it did not know and drew that part again. The phone layout (ADR 2026-12-23-phone-site-pages) has many such boxes. It also has no room beside Home's headline for the scene.

## Decision
- A box that moves by itself renders `<FestivalLayer />` as its last child: the header, the bottom bar, a deck, a tab's page, an article, a side rail, the reading tools. It is an empty element whose inside React leaves alone.
- `layerOf` in `lib/festival/page.ts` finds the nearest one. A part in a box that moves and has no layer is not dressed, because its drawing would stay behind.
- On a phone Home has an empty strip above the headline, open only while a festival is on. `wear.ts` draws the desktop's scene in it, smaller. No festival has drawings of its own for phones.
- A line in the boot script names the festival on `html` before the first paint. The server sends the festival for yesterday, today and tomorrow, and the browser picks by the reader's date.
- Things lie only on parts that have an edge: a border or a colour of their own.

## Why
Waiting until React is done has no public signal. A shadow root would hide the layer from React, but it changes how text in an article is selected. Drawing the scene behind the headline on a phone put it behind words, which the board forbids.
