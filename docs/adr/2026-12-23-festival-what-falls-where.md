# What falls does so in a scene or in empty space, never over the page

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-layers-and-phones)

## Context
Snow, petals and leaves were seen only on Home. The owner wanted more of it, lightly, and had before asked for nothing over words, nothing over the page and nothing that moves in the admin.

## Decision
- One description of what falls, `Falling` (`lib/festival/scatter.ts`), serves both places: `driftDown` for the margins and `withFalling` inside a scene.
- Beside a page's title things fall no higher than the row the title stands in (`room.tall`). On a phone that row is the one with the buttons, so nothing passes over the title above it.
- `measureAir` (`lib/festival/page.ts`) says where there is empty space: the gaps between an article and the panels beside it (`air.sides`), or the page's margins. A gap that is too narrow is null, and nothing falls in it. While somebody reads (`air.reading`) half as many fall.
- Home is `air.home`, and keeps its own amount.
- Still off with the reader's switch and with reduced motion: `withFalling` then gives the scene back as it is.

## Why
A canvas over the whole page that skips the words was rejected: things would vanish and come back at the edge of every paragraph, and it would cost a drawing the size of the window on each frame. In a scene only that scene is drawn again.
