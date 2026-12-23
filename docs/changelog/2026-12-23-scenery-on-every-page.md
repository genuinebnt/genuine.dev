## Scenery on every page and on the site's own tools
- All eight worlds of the year (Fantasy quest, Space opera, Retro arcade, Neon city, Sky city, Underwater city, Ninja village, Slice of life) now dress what only the festivals did: a street of the world stands beside the title of Articles, ⌘K has somebody on its corner and a landscape under its facts, and a search or a page that finds nothing has a place of its own.
- Each has its own focus timer (a fuse that burns down, a ring of melon that gets eaten, a garden that grows), its own reading line with somebody who travels along it, a mark for each part of a series, a medal for a finished post, and its own look for the assistant's welcome and for when it is working.
- `lib/festival/worldTools.ts` holds what these parts have in common, so a world only says what it draws (`<world>/tools.ts`). The drawings of Sky city, Ninja village and Slice of life moved to a `things.ts` each, because the scene and these parts now share them.
- A small thing on a bar (the assistant's input, the reading bar) looks for a spot clear of words first, and stays away where there is none.
- Scenery is still on the public pages only, and has no day in the header's clock, because a world has no day of its own.
- Decision: ADR 2026-12-23-worlds-on-every-page. Board: `docs/redesign/Refresh59-All-year-scenery.html`.
- The words inside the focus timer fit its ring ("FOCUS 1/4"): the last digit used to touch the ring, which shows once the ring is a drawing.
- The browser smoke test waits for the article that is shown, not for its hidden copy while the page streams in.
