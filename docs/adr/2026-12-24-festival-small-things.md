# A festival puts a different small thing on every card

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-one-close-group and ADR 2026-12-23-all-year-scenery)

## Context
The owner looked at the all-year worlds beside Christmas: the worlds have small things here and there all over the interface, Christmas had only snow. A world puts a different thing on each card, on every other tile and button, on the bars, along the progress line and in the footer. The festivals covered every part with one substance (snow, petals, confetti) and stopped there.

## Decision
- A festival has a handful of small things that stand on its cards in turn, each with a movement of its own while the card is pointed at. Each festival's are in its `keepsakes.ts`; `lib/festival/standing.ts` places them (`withStanding` on cards, `trifleOn` elsewhere). In the admin they stand still.
- They ask `standingRoom` first. Where words, a control, a section's line or a chart (`CHARTS` in `page.ts`) is in the way, the card has only what lies on it. They are asked again when a box over the card arrives or grows.
- Cards that follow each other closely (`Part.roomOver`) have only a trifle, and not all of them: a third of a thing may stand before the foot of the card above it, no more. A bar at the top of the window has nothing on it.
- What is too small to hold one (a tile, a button, a bar) gets a trifle on every other one: at Christmas a ball or a sprig of holly.
- The footer has one small place in it, the timeline's tall days wear something, and the progress line passes small things on its way.
- The line beside a section's name is something long and low that belongs to the festival and lies or stands on the ground: a toy railway, footprints, a stream, a fence, railings. No garland and no stem with things on it: they looked alike from one festival to the next. What moves along it (the train, the walkers, the boat, the clock's hands) differs from one line of a page to the next. The drawing is in place of the page's own line (`replaces`).
- No thing hangs in the air. By day a lantern or a candle is lit only while its card is pointed at.

## Why
One thing repeated on every card was tried first and reads as a pattern, not as a place somebody lives in. Things on every button and tile were rejected as too many: a row of them pulls the eye from the words.
