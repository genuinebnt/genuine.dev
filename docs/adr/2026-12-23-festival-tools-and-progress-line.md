# Festivals dress what opens over a page, and follow a number

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADRs 2026-12-23-festival-layers-and-phones and 2026-12-23-festival-parts-of-more-pages)

## Context
The owner approved drawings for ⌘K, the assistant, the focus timer, the clock, the Articles title and the progress line. ⌘K, sheets and the assistant are outside the page that `wear` watches, a timer and a scroll change a number many times without changing the page, and some drawings belong behind the words of their box.

## Decision
- `FestivalLayer` says when it comes and goes (`lib/festival/boxes.ts`), and the page is dressed again then. Nothing watches the assistant's text for changes.
- `FestivalLayer behind` is a second kind of layer, under the words of its box. Which parts use it is one list in `lib/festival/page.ts` (`BEHIND`).
- `Drawing.follows` reads a number from an element and draws again only when it changes: how far a page is read (`--sp`) and how far a timer has run (`--p`). It has no clock of its own.
- `Drawing.replaces` marks the element with `data-worn`, and the stylesheet hides what the site draws there.
- `Drawing.isSign` lets one drawing move in the admin, where everything else stays still. It is for a sign that something is going on and nothing else.
- `Part.room` has a `floor`, so what stands beside a title can stand on the card under it.
- Each festival's traveller is a file of its own (`<festival>/strip.ts`), loaded with that festival.
- With a traveller on the line, a header that leaves keeps a 15 px band on the screen instead of the 2 px line alone.
- A costume's `dress` ends in `default: return null`: a festival names only the parts it has a drawing for.

## Why
Asking boxes to announce themselves costs one event when a panel opens; an observer on the whole document would run at every word of a streamed answer. The band is there because a sleigh over a line of code reads as part of the code.
