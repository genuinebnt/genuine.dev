# Festival drawings are canvases laid over the page

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
The owner wants the site to dress up for festivals and seasons (board `docs/redesign/Refresh57-Festivals.html`): a scene at Home's top right, and snow or confetti on the site's own cards, buttons, numerals, progress ring, header and footer. It has to be subtle, change with day and night, move, and be possible to stop. Most days have no festival, and those must cost nothing.

## Decision
- One client component, `components/Festival.tsx`, decides which festival is on by the reader's own calendar. Only then does it load the engine (`lib/festival/wear.ts`) and that festival's drawings (`lib/festival/<name>/`), as separate chunks.
- A festival is a **costume**: functions that draw a part of the page of a given kind and size (`lib/festival/costume.ts`). It knows nothing about the DOM. `lib/festival/page.ts` is the only file that names the page's classes and measures them, and `wear.ts` keeps each drawing on its part while the page changes.
- Drawings live in layers beside the page, never inside its components: one behind everything, one over the cards, and one inside each part that does not scroll with the page. They take no clicks and are not read out. A canvas exists only while its part is on screen or near it, and canvases are made a few milliseconds per frame.
- Colours are mixed from the theme's own ground, so every theme family works without a list of its own.
- Motion follows elapsed time and one clock. With motion off (the reader's "Festival animation" switch, the owner's switch, or Reduce motion) the same drawing stands still and nothing is left hanging in the air.
- Dates and switches are one settings blob, `festivals`, with a season for each festival as two days of any year. Where two overlap the shorter one shows, so a holiday can lie inside a season.
- `/?festival=<name>` shows one in that tab only, on any day; `none` shows the plain site. The page checks use `none` (`frontend/parity/plainSite.mjs`), so they find the same page all year, and the festivals have screens of their own.

## Why
Pictures or SVG would not fit cards of every size, or follow the theme. Adding ornaments to each component would have touched every card on the site and left them there for the rest of the year. The date is read in the browser because pages are cached and readers live in different time zones.
