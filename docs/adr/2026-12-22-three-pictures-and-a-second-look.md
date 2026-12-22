# Pictures are written as data, held against the text, and looked at once

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
"Add a diagram for it" drew one picture, always boxes and arrows, and the model never saw it. Nothing said when a name or a number in it was
made up. `POST /admin/ai/compose` takes pictures since PR 794. The owner approved the board `AskDrawing.html` (AGENT-PLAN 70.4).

## Decision
- One call returns three pictures of different kinds as data, and `lib/editor/threePictures.ts` writes the block for each: `:::flow`,
  a Mermaid sequence, `:::matrix`, `:::timeline` or `:::chart`. The model writes no Markdown and no SVG. A picture that is wrong is asked for
  again by itself; the right ones are kept.
- A picture is held against the text by plain comparison (`lib/editor/madeUp.ts`). A number has to be in the text. A name has to share a word
  with it. What an arrow or a cell says is the drawing's own wording, so only its numbers count. A number goes back to the model once or twice;
  what is left is marked for the author, who decides.
- The second look is a request with a picture, made in the browser: the block is drawn off to the side as a post draws it, and its SVG is
  copied with the styles it came out with (`components/editor/drawing/pictureOf.ts`). It runs once, on the picture that is recommended and on
  another when it is picked. A look that fails leaves the picture as it was, and the card says so. Tables, timelines and charts are HTML,
  laid out by the browser, and are not looked at.
- A photo is read into the same spec as a drawing. It is made smaller first, which leaves out where it was taken, and it is not stored. Its
  words may be somebody else's, so inserting the drawing marks the draft as holding outside words, as an import does.
- The pictures request carries neither the draft nor the blocks around it.

## Why
- Data and not Markdown: a table with a missing cell or a Mermaid line with a semicolon in it cannot happen.
- Rejected: asking a model whether something is made up. It costs a call and can be wrong in both directions; a comparison cannot be talked
  round, and "not in your text" is exactly what it knows.
- Rejected: rendering on the server. It has no browser, and the picture has to be the one a reader gets.
- Rejected: looking again after a correction. The rounds would have no natural end, and the author sees the result next.
