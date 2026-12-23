# A scene's place runs on, its group does not

- Date: 2026-12-23
- Status: ✅ accepted
- Adds to: ADR 2026-12-23-festival-one-close-group

## Context
Scenes beside a title keep to 540 px, so on a wide page they stood on a short piece of ground with nothing round it. The owner wanted them to "cover more ground", after having asked for "things closer".

## Decision
- The group keeps to `room.x` and `room.w`. What lies far behind it, and what is spread out by nature (stars, birds, boats, people far off), has the row's whole width (`wholeStretch`, `lib/festival/onTools.ts`).
- It grows only to the left. The right end of the room is where the title's boxes begin, and nothing passes it, glows included.
- What is spread out stands at fixed distances left of the group (`spread`), so a wider page shows more of the same place and moves nothing in it.
- Things are close together only for a reason, with open space between.

## Why
Stretching the background with the page was tried: one small shape repeated like a border ("Autumm and fantasy quest u sure?"). A festival keeps its short scene until it has a real place to show.
