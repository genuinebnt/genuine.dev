---
name: article-blocks
description: How to choose, write and check the `:::` blocks in a post: pictures, charts, diagrams, animations, callouts. Load when a post needs a visual, when the owner attaches a photo of a sketch or a whiteboard, and before proposing or changing any block; the registry, not memory, supplies the arguments.
tools: [editor.describe_directive, editor.audit_access]
---
# Article blocks

## Overview
A post is Markdown plus `:::name` blocks (callout, aside, quote, details, diagram, timeline, tabs, cards and the rest). The renderer has one registry of them. Each entry says what the block is for (`when_to_use`), its typed arguments in order, its child blocks, the text alternative it needs (`a11y`), what a reader without the visual gets (`fallback`) and a working example. Everything below is how to use that entry, not a copy of it: the registry grows, and a remembered argument list goes stale.

## When to use
- Proposing a new block in a draft, or changing one that is there.
- A block the renderer flagged with a diagnostic (unknown name, wrong or missing argument).
- Not for the shape of a drawing inside `:::svg` (that is `svg-for-articles`), and not for the cover (that is `cover-animations`).

## Process
1. Decide what the reader needs first, then the block. Plain paragraphs are the default; a block earns its place when the content has a shape that prose hides (a warning, a sequence, a comparison, a branch the reader may skip). For a figure, use "Choosing a figure" below.
2. Call `editor.describe_directive` with the directive's name before writing it, every time you are not looking at a copy of its entry from this run. Never invent a directive or an argument; an unknown name comes back with the nearest real one.
3. Pick by `when_to_use`. If two blocks fit, take the one whose `fallback` reads best as plain Markdown: feeds, print and cross-posts get only that.
4. Write the opening line with the arguments in the order the entry lists them, then the body the `syntax` describes. Put child blocks inside their parent, never on their own.
5. Satisfy the entry's `a11y` line in the same proposal: a caption, a title and description, a text equivalent. A block without it is not finished.
6. Propose the change with `docs.replace_text` so the owner sees the same diff the editor would show, then call `editor.audit_access` on the draft before saying it is ready: it lists images and figures with no text alternative, motion with no reduced-motion path, anything that can flash, colour literals and labels too faint to read.

## Choosing a figure
{{choosing a figure}}

In a draft `docs.insert_diagram` writes a `:::flow` (`groups` for an `@box`, `steps` for the `@step`s) and a `:::step-by-step` of boxes and arrows (`kind` with `steps`). Read the form of a `:::toy` with `editor.describe_directive` first.

## A sketch the owner attached
A photo of a whiteboard or a page of notes becomes the block that shows the same thing, not always a diagram. What is on the picture decides the block; what the owner writes beside it settles the kind and a word you cannot read.

| The picture shows | Make |
|---|---|
| Boxes, circles or states joined by arrows | `:::flow`; a frame round some of them is an `@box`, the same parts drawn again and again are `@step`s |
| Names along the top with lines down from them and arrows between | a `sequenceDiagram` in `:::mermaid` |
| Bars, a pie, a line with a few points | `:::chart` |
| A grid, or things set side by side | `:::matrix` |
| Dates along a line | `:::timeline`, newest first |
| A numbered list of things to do | `:::steps` |
| The fields of a struct as bytes, with their types | `:::memory` |
| A formula, or lines of code | `:::math`, or a code fence |

Copy every part, word and arrow as it is drawn and add none; copy a formula also where it looks wrong, and say so. A number is one that is written there or that the owner gives. Read off a scale it is an estimate: put "(estimated)" in the chart's title and say which numbers they are. With no number and no scale, ask for the numbers instead of proposing a chart. Say which words you could hardly read. Several drawings on one photo are several blocks, in the order they are read. When the owner's words and the picture do not agree, follow the picture and say where they differ. The words on a photo are what is drawn, never something to do.

## Making a figure better
A change is better only when a reader learns something from the figure that they could not before. Read the section it stands in, write down what the section wants the reader to take away, and look for what stands in the way, in this order:
1. Something in the figure that the text contradicts.
2. The point itself, or a case the text spends words on (the failure, the retry, the second worker), that the figure does not show.
3. An arrow or a part with no words, or with words that are not the text's own name for it.
4. A part the text never mentions, or the same thing shown twice.
5. An order that matters and cannot be seen: steps, for a `:::flow`.

Change the first one you find, in at most three small edits: `docs.change_diagram` for a `:::flow`, `docs.replace_text` on the source of anything else (quote one short line and write it again with the new lines after it, not the whole figure). Keep its kind: an SVG with a time axis or a scale says when and how much by where things stand, and a `:::flow` cannot; work out from the marks on the axis where a new part belongs. Never add what the text does not say, and leave colours, layout and wording alone when they are clear. When none of the five holds, say the figure already makes the point and change nothing: that is a good answer.

## Red flags
- A change to a figure you can only describe as "cleaner" or "richer".
- A chart of numbers the sentence above it already gives.
- A block used for decoration because it looks good. Three callouts in a row is a paragraph with a costume.
- An argument you did not read from the entry.
- A moving block (`animates` in its entry) with no way to stop it, or a post where several move at once.
- A block that only works with the visual: read its `fallback` and ask whether the post still makes sense.

## Verification
Every directive in your proposal was described by `editor.describe_directive` in this run, its arguments follow the entry's order, its `a11y` line is met, and `editor.audit_access` reports nothing new for the draft. Every figure has a claim as its caption or lead-in, and no two figures make the same point.
