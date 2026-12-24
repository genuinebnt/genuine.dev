# One list of every theme part

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
Twenty-two themes were drawn one after the other, and each new idea reached only the theme it was drawn for. A part a theme lacked was simply missing: nothing said whether it had been forgotten or left out on purpose.

## Decision
- `Costume` in `frontend/lib/festival/costume.ts` is the list of everything a theme has. Every field is required. What a theme should not have is `leftOut("why")` in the same place, so the site does not build while a theme misses a part.
- What every theme does in each place is written down once, in `components/admin/settings/festivals/does.ts`, and Settings shows it.
- `lib/outfits.ts` names the themes and imports nothing, so the scripts and the layout check read the same names as the site.
- `lib/festival/themes.test.ts` checks what types cannot: that every part really draws in both looks, that every chapter of a story and every state of a hidden thing looks different, and that dawn, dusk and the plain hour differ. It writes `docs/THEMES.md`.
- The live parts (story, hidden thing, the air and the lights of dawn and dusk) are drawn into the scene's still layers. They change when the hour, the day or a press does, and cost nothing in between.
- What the tab wears is changed in the reader's browser only. The page as the server sends it keeps the site's own icon.
- The clock is the reader's device. Sunrise and sunset follow from its time zone; nobody is asked where they are.

## Why
A checklist in a document would be forgotten; a required field cannot be. Optional fields with a warning were rejected for the same reason. A layer of its own for the live parts would have kept them out of the existing drawings, but on a phone each layer is one more large canvas for the browser to put together.
