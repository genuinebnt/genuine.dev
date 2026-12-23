# Winter's cards are ice, and a drawing can ask for bare space

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-drawings)

## Context
The owner asked for Winter's cards to look icy, with cracks in place of the frost in their corners. The first cracks were branching lines, and the owner asked whether real ice looks like that. It does not: branching lines are broken glass.

## Decision
- `lib/festival/winter/ice.ts` draws a crack as photographs of clear lake ice show it: a sheet that slants down into the ice, so it has a bright line where it meets the surface and a pale streaked face that fades with depth. Thin lines, bubbles and an ice pick's mark go with it. No photograph is on the site.
- A crack crosses a card, so it needs more room than a twig. `Part.isBare(area)` says whether a stretch of a card holds no words, no control and no drawing of the card's own; `Part.isEmpty(area)` still ignores drawings. Where things are is measured once for each card, when a drawing first asks.
- A card with no bare stretch of 80 pixels gets no crack.

## Why
Shorter cracks looked like feathers. A crack behind a cover's drawing looked like part of the diagram. Asking the page again for every candidate route made a card cost dozens of measurements.
