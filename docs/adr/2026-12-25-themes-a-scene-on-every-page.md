# A theme can have another scene on every page

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: none

## Context
The owner asked for a massive city in which every page is another part of it, with things no other page has. A theme had one scene for a title, beside that of Articles, and the same small things on the cards of every page. On a phone there was no room beside a title at all.

## Decision
- `SitePage` (`lib/festival/sitePage.ts`) names the pages a reader can be on. Every part of a page and the air know theirs (`Part.page`, `Air.page`).
- `Costume.parts` has a new part, `place`: the scene beside the title of every page but Articles, with a switch of its own ("Other pages"). Like every part it is required of every theme. The themes that have one scene so far say so with `ONE_SCENE`; `ONE_FOR_EVERY_PAGE` in `themeChoices.ts` lists those that have more, and only they have the switch.
- A world gives them as `districts`: `beside` has a scene for each page with a title, `onPage` the small things of its cards, header and margins.
- A scene can be a `Vista`, one picture that runs on to the left for as long as there is room, where it was always things that stand on a ground.
- `room.ts` finds the room for it: beside the title, in the page's large card, right on a page without a title row, or over a row of controls. On a phone the page keeps a strip over its title from the first paint (`--fest-strip`, written into `_festival-colours.scss` for the themes that have places), and the scene is drawn there from one edge of the screen to the other.

## Why
A strip over the title is the only place a phone has for a scene without taking width from the words, and it is where Home has had one since the first festival. Its height is kept by the stylesheet, so nothing moves when the drawing arrives. A list of pages in one type means a new page asks every such theme for its scene, as a new part asks every theme.
