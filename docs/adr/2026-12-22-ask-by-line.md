# Blocks written as lines are changed line by line

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Asking about a drawing changes its recipe through typed edits (ADR 2026-12-22-drawings-keep-their-recipe). Charts, struct layouts, sliders,
Mermaid, timelines, tabs and tables already store what they show as lines, but asking about one rewrote the whole block and offered
all of it or nothing.

## Decision
- The model answers with changes to numbered lines (`set`, `after`, `remove`, `order`), grouped into one tick per thing the author may want
  without the others (`lib/editor/askLines.ts`). Lines that are not named cannot change.
- A set of changes is checked by what draws the block: the site's renderer, and Mermaid's own parser for Mermaid. A problem the block
  already had is not held against an answer.
- `askBlock` gives drawings and line blocks one shape, so there is one ask box, one set of states and one Undo for all of them.
- What can be tapped is read from the drawn block and matched to its source in the editor (`lib/editor/askKinds.ts`). The pages readers get
  carry nothing for it.
- A code block is one of these blocks: its line numbers are what is tapped, and line 1 of its Markdown, the fence, may not change. Drawing or
  testing a line makes something new, so those two run the editor's own tools and go after the block.
- A picture kept as SVG has no useful lines. Its elements are numbered on the way to the model, which answers with changes to those numbers
  (`set`, `text`, `name`, `after`, `remove`, `lib/editor/askSvg.ts`); the numbers are never saved. A picture that turns out to be boxes and
  arrows is offered as a recipe first.
- A new kind of block written as lines needs one entry in `askKinds.ts`: its parts, and what is worth asking.

## Why
- Typed edits for each kind (as `edit_flow` has) would be seven more edit languages in the renderer, and Mermaid alone has a dozen grammars.
- Rejected: line numbers in the rendered HTML. They would weigh on every page and every feed for something only the editor uses.
- Rejected: a diff of a whole rewrite, cut into ticks. The pieces of a diff are not the pieces an author thinks in.
