# Small things on every card, different on neighbours, and "Calmer" only where it shows

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: part of ADR 2026-12-24-themes-calmer-switch (the switch in all themes, figures a screen apart)

## Context
The owner enjoys the small decorations and asked that none get lost, and asked what "Calmer" does outside Christmas. Somebody who saw all 22 themes with the switch on and off found a clear difference in two. With every card dressed, seven themes had the same thing in the same place on each row.

## Decision
- `CAN_BE_CALM` in `themeChoices.ts` lists the themes with the switch: Christmas and Winter, whose snow and ice weigh the most. `placesOf(outfit)` is what a theme has switches for. The others dress every card.
- Figures stand on every dressed block with room for them. The rule that kept them a screen apart (`quietOnes`, `Part.isQuiet`) is gone.
- Neighbours differ in what lies there and where: `inList` in `world.ts` for the worlds (something small by turns with one of four or five low things, places in `PUT_DOWN`), `restingEnd` in `standing.ts` for the festivals.
- `PANEL` in `page.ts` covers the panels of every public page, so the worlds dress each card there and not every other one. A panel with cards inside is one thing and wears the theme on its top.

## Why
Leaving things out was the wrong way to calm. What tired the eye was repetition, not number.
