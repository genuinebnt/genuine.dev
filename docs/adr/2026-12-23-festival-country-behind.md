# The country behind a festival's scene is drawn once and measured from the scene

- Date: 2026-12-23
- Status: ✅ accepted
- Adds to: ADR 2026-12-23-festival-longer-scenes

## Context
Six festivals (autumn, spring, Halloween, Easter, Christmas, Valentine's) had no far part that could go on: a longer row of the same bushes or roofs reads as a border.

## Decision
- Each has one file that draws the place its scene belongs to: `farm`, `brookside`, `graves`, `pasture`, `farVillage`, `swanLake`. It lists its things with fixed distances left of the group, no two groups alike.
- `lib/festival/country.ts` holds what they share: ridges that thin out at both ends of the row, standing things on them (left out near the title), a way that leads there, and far buildings.
- Articles, the Library and the Calendar of a festival draw the same place behind different groups. `shelfBeside` gives the admin's scenes a canvas over the whole row for it.
- Sizes tell the distance: a church there is lower than a basket in front.

## Why
Measured from the group and not from the page, a wider page shows more of one place and never stretches it. One drawing for three pages is less code, and a reader meets the same country again.
