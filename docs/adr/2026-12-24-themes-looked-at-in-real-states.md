# Themes looked at in real states

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
Winter's Home grew an ice lantern for every post a reader finished. With a few read it looked right, and so did every picture of it. With sixty read the lake was full, some lanterns stood on an igloo that had been added later, and all of them were lit under a day sky. No check could see it, because every picture was taken with nothing read, at noon.

## Decision
- **A theme is looked at in the states readers have**: nothing read and sixty posts read, noon, dusk and night, early and late in its story, with what can be found already found, on desktop and phone. `frontend/scripts/theme-states.mjs` puts a theme's states on one sheet.
- **What grows with a reader's progress has a full state**, drawn on purpose, that still looks good. It is the state long-time readers see most.
- **The drawing is judged by others than who drew it**: one who only looks for faults, an experienced one who says how to make it better, and an ordinary person who asks whether the scene makes sense. The order is in `docs/THEMES.md`.
- **Lamps follow the light that is shown, not the clock.** `hour.ts` gives `lamps` from how warm the light is, so in the light look they burn only at dusk and dawn, and `down` for how far the sun is down, which moves things in the sky.
- **Tiny decorations are not clutter.** One is moved or left out only where it covers words, lies on something else or makes no sense where it stands.

## Why
Comparing screenshots in CI was rejected: a picture that differs is not a picture that is wrong, and nobody would have drawn the full lake as the expected one. Leaving out what grows was rejected too: readers like that a scene knows them.
