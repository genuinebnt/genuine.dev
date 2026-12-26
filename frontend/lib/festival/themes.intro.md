# Themes: the list of everything each one has

This page is written by `frontend/lib/festival/themes.test.ts` from the themes themselves; the words above the lists are in
`frontend/lib/festival/themes.intro.md`. Do not edit it by hand: run `npx vitest run lib/festival/themes.test.ts -u` in `frontend/`.

A theme is a festival (`FESTIVALS`) or a world that can stay all year (`WORLDS`), both in `frontend/lib/outfits.ts`. The list of what a
theme has is one type, **`Costume` in `frontend/lib/festival/costume.ts`**. Every field is required, so the site does not build while a
theme misses one. What a theme should not have it leaves out in the same place, with a reason: `leftOut("…")`.

**A new idea for one theme is a new field for all of them.** Add it to `Costume`, let the type checker name every theme that needs it,
a place in `PLACES` (`frontend/lib/themeChoices.ts`), which is its switch in the settings, and its words in `DOES`
(`frontend/components/admin/settings/festivals/does.ts`), where every theme says what it does there. The kind of part is matched to its
place in `SWITCH_OF` (`frontend/lib/festival/page.ts`).

**What only one theme can do is an option of its own** in `THEME_OPTIONS` (`frontend/lib/themeOptions.ts`): on or off, or one of a few.
Every theme has some. The settings list them from there, and the drawing asks `ownOf(theme, look)` how they are set.

## Adding a theme

1. Name it in `frontend/lib/outfits.ts`; the type checker then asks for its name, its colour, its icon, its words and its drawings. A
   world is also a `Scenery` in `backend/src/domain/festivals.rs`.
2. Draw it in a folder of its own under `frontend/lib/festival/`. Its Home scene has a dawn and a dusk: the sky is `twilight`, with the
   theme's own air where it needs one, and what gives light is drawn lit or unlit where it stands with `look.isLit(place)`. In the light look lamps burn only at dusk and dawn. A world is made with `worldCostume` and `worldTools`, which ask for each of
   its drawings by name. Its `alive.ts` has what makes it live:
   - `tale`: something in Home's scene that is a little further along every day of a festival, or every week of a world. Every chapter
     has to look different in both looks.
   - `secret`: one small thing that answers a press, and is changed again the next day. It stands where a phone shows it.
   - `sign`: the board of its error pages.
   - `icon`: its own sign, for the browser's tab and the settings.
3. Nothing of this may run all the time: the story, the hidden thing, the lamps and the sky are drawn into the layers that stand still. Beside the Articles title
   it is the other way round: what moves by its nature moves there, slowly, on a phone too.
   **Every page has a moving picture of its own beside its title.** `pages` of the theme (its `pages.ts`) names one for each page with a title,
   and a reader loads only that of the page they are on: each is a module of its own that exports a `MakeOwnPage`. A picture is a `Vista`
   (`vista.ts`): it runs on to the left as far as there is room, what matters is on its last 280 px, the ground is at y 0 and it is 122 high.
   The large card of a series shows only the last 220 of them, and the first 50 of those are thin. A phone and a tablet show the picture as a
   strip over the title, a phone only the lower 96 of it; the stylesheet keeps the room (`--fest-strip`). What moves in it is even after a
   minute (`PICTURE_LOOP`), and most readers see only the first ten seconds, so second 0 shows it at its best.
   **It is simple:** the page is the sky, and before it stand one thing and somebody who is with it, with one small movement and a tiny moment
   every twenty seconds. No words, one warm light, no glow by day, one side quite empty. A page is about the same thing in every theme: five
   in a row (Series), one step after another (a single series), a reader (Wiki), things on a line (Graph), something half hidden (Discover),
   four places (Topics), one of them (a single topic), a small wonder (TIL), A B C in what the theme is made of (Glossary), a warm place with
   one seat free (Guestbook), something mended (Changelog), the post (Follow), something that breathes or glows (Status). `small.ts` has what
   all of them need (a blink, a moment, eyes), `paint.ts` brushes, and a theme its ground, its plants and its lamp
   (`christmas/pages/quietSnow.ts`). Only Megacity is full on purpose. A theme that has them is in
   `ONE_FOR_EVERY_PAGE` (`themeChoices.ts`), which gives it the switch "Other pages"; the others say `ONE_SCENE` until they have theirs. A world
   made of many places can also have small things for the cards, the header and the margins of each page (`onPage`; Megacity does).
4. Take its pictures with `node scripts/festival-pictures.mjs <theme>`, and draw the one for shared links with
   `node scripts/share-pictures.mjs <theme>`. Draw that one again after changing Home's scene.
5. Look at Home as real readers have it: `node scripts/theme-states.mjs <folder> <theme>` shows it with no, some and very many posts read, at
   noon, dusk, dawn and night, in both looks and on a phone. What grows with every post read has to be a good picture when it is full, and
   nothing new may stand where something will grow. Every change to a theme is looked at this way before it is merged, by somebody who did not
   draw it.
6. Run `npx vitest run lib/festival` (each part really draws, in both looks) and `just check-ui` (every page, on three widths).
