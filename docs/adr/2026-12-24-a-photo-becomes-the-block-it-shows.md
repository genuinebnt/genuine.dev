# A photo becomes the block it shows

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: the photo part of 2026-12-22-three-pictures-and-a-second-look

## Context
A photo of a sketch could only become a `:::flow`; a hand-drawn chart or table was refused as "no boxes joined by arrows". The owner asked that
the right kind is found without being told ("Ya or a sequence or something else too"), and that a sketch can be described ("And i can describe
optionally").

## Decision
- One request says what kind each drawing on the photo is and what is in it: a diagram (with frames, and with steps when the same parts are
  drawn several times), a sequence, a table, a timeline, a chart, a formula, code, numbered steps or a memory layout. Up to three drawings
  on one photo become up to three blocks, in the order they are read, each with its own tick (`lib/editor/fromPhoto.ts`).
- The blocks are written by `lib/editor/pictureBlocks.ts`, which "Add a diagram" uses too. What a picture made for a text has to keep to (five
  people, three columns) is asked for in `threePictures.ts` alone: a copy of a sketch is as wide as the sketch.
- The photo decides what is there. The author's line can settle the kind, a word that is hard to read or a number that is not in the picture;
  where it and the photo do not agree, the card says so.
- A chart says where its numbers come from. Read off a scale they are estimates, and the title says "(estimated)" until the author takes it
  out. With neither numbers nor a scale there is no chart: the card asks for the numbers.
- A diagram and a sequence are held beside the photo as a picture, as before. What the browser lays out (a table, a chart, a formula) cannot be
  made into one, so the block is held beside the photo as it is written.
- Nothing is read until "Make the block" is pressed, so a line can be written first. An earlier result stays while the photo is read again.

## Why
- One request and not two (first the kind, then the data): the kind and the data come from the same look at the photo, and a wrong kind is put
  right by a word in the description.
- A chart prints its own finding ("16× Lock-free"), so a guessed number would be stated as a fact in the author's name.
- Rejected: a picker for the kind. The line does the same and says more ("the left one, as a table").
- Rejected: keeping the photo. It is read and gone, as before.
- Not known yet: how well a real model reads each kind of sketch. See `AI-LIVE-FLOWS.md`.
