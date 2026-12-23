# A world beside a title is one place, not a row of things

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-all-year-scenery)

## Context
Beside "All articles" each world stood a row of small things with wide gaps between them, some of them twice. The owner looked at one and asked for a review of the drawings of every theme, by day and by night. The same review found things on cards that touched a section's line or a label, small things that stood alone beside the headline, and medals that ran into the words next to them.

## Decision
- `shelf` in `lib/festival/worldTools.ts` draws one place at the right end of the room, at most 460 across, on land as wide as itself. A `Stand` is measured from the middle of that place, so its parts keep their distance on every window. A narrower room makes the place smaller. Under 300 px, as on a phone, it is another place with one or two things at full size (`few`), not the same one made small. It never spreads it out. One place is not a crowd ("Dont cramp too much"): each thing is seen whole, two or three may overlap, and there is open ground at the sides.
- Something stands on a card only where `standingRoom` finds a place free of words and of a section's line, with 3 px to spare. A place that a scrolling row would cut off at the top is not free either. Where there is none the card stays plain, and nothing is drawn in its stead. The card that carries Articles' scene and the one with a medal are taken (`TAKEN` in `lib/festival/page.ts`).
- No world hangs anything from the header beside the headline. `fromHeader` is for festivals only.
- A medal reaches at most 8 px to its right. The words begin at 14.
- A night drawing has light in it (a lamp, a window, a lit sign) and enough contrast to be read, not only darker colours.

## Why
Things in a group explain each other: washing belongs to a house, a gantry to a rocket. Spreading them over whatever room there was made the drawing depend on the window and left copies to fill it. Moving a thing a little when it touched words was tried before and only moved the problem to the next width.
