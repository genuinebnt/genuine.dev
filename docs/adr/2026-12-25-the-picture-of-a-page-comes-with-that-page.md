# The picture of a page comes with that page

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: the part of `ADR 2026-12-25-themes-a-scene-on-every-page` that made the scenes of all pages with the costume (`districts`)

## Context
Every theme gets a moving picture of its own on each of thirteen pages. A theme is one script that a reader loads for any page, and Megacity's had grown to twice the size of the others with its pictures in it, of which a page shows one.

## Decision
- A `Theme` is `{ make, pages }`. `make` draws what is on every page. `pages` names, for each page with a title, a dynamic import of the module with that page's own things (`OwnPages`), or says why there are none (`ONE_SCENE`).
- `forPage(theme, page)` (`ownPage.ts`) loads the one that is needed and hangs it into the costume as its `place`. If that module does not come, the page is dressed without it.
- What a page has of its own is `OwnPage`: `beside`, a `Vista` for the title, and, where a world wants it, `onPage` for the small things on cards, header and margins.
- A picture has a clock of its own, a minute long (`PICTURE_LOOP`), so that something can happen in it once and in order. A theme's small things keep their short loop. `Drawing.loop` says which one a drawing goes by.
- The brushes, the people and the room of a picture (`paint.ts`, `folk.ts`, `vista.ts`) are shared by all themes. A theme adds its colours and its own small things.

## Why
Thirteen pictures for twenty-three themes are about three hundred modules. With them in the theme's script each page would load twelve pictures nobody sees there. A list of loaders in one type keeps the rule of the schema: a new page asks every theme with pictures for its own.
Splitting by hand in the component was rejected, because then the pages that are not the site itself (the backup page, the pictures for shared links) would each need the same list again.
