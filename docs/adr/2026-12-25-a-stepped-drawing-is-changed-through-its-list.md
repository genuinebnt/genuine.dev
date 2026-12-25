# A step-by-step drawing the site made is changed through its list, not its shapes

- Date: 2026-12-25
- Status: ✅ accepted

## Context
A `:::step-by-step` keeps only pictures: an SVG for every step, and beside it one laid out for a phone when the wide one does not fit there. Ask changed it
as it changes any picture, by numbering the shapes and having the model edit those. Tried with a real model, "the reader should see that the executor is
asleep in the middle" took three calls and was refused each time: the model added a step without a phone layout, because it had never been shown that there
was one. A smaller change did go through and left the phone picture with the old words.

## Decision
- `render::diagram::stepped::read` gives back the boxes and steps a block was drawn from, in the shape a model writes them. It answers only when drawing
  that list again gives the very same block, so a drawing somebody moved or redrew by hand is never drawn over.
- For such a block the model edits the list (`frontend/lib/editor/askStepped.ts`: change, add or drop a step, change or take out a box), and the site draws
  every step again in both layouts.
- Any other picture is still changed by its shapes (`askSvg.ts`), and its layout for a phone is now part of what the model reads and has to change.

## Rejected
- **Keeping the list in the block beside the pictures.** Two records of one drawing, and nothing to say which is right after somebody edits one.
- **Reading the list back loosely** and drawing over small differences. It would undo by hand what somebody did by hand, without a word.

## Consequences
- A block drawn by an older version of the layout does not read back once the layout changes. It is then changed by its shapes, as before.
- What a version was made from says which of the two its changes are for (`KeptChanges.toList`), so one stored earlier still opens.
- The assistant makes such a block from the same list (`docs.insert_diagram` with `kind: step-by-step`), so what it adds can be changed this way too.
