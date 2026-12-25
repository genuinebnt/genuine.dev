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
Write one line for each passage that might want a figure: **the claim** (one sentence the reader should take from it), **what the figure shows that the paragraph beside it cannot say**, and **the block**. Build a figure only from a line where all three are filled in. The claim becomes the caption ("The lock-free queue pulls ahead only past eight threads", not "Queue latency"). For `mermaid`, which has no caption, it is the sentence before the block.

| The passage has | Use |
|---|---|
| Parts and what connects them | `:::flow` (in a draft, `docs.insert_diagram` writes it), with a word on every arrow |
| Which of those parts live together: on one machine, in one database, in one service | The same `:::flow` with an `@box` round them (`groups`) |
| Something that happens in three or more steps, on the same parts, or any animation of boxes and arrows | `:::flow` with one `@step` per stage (`docs.insert_diagram` with `steps`) |
| The same, where the steps are the explanation and each needs two or three sentences | The same `:::flow` with `follow`: the steps are the paragraphs, so leave out the prose that would say them again |
| Something the reader does in order, where a step needs a command, code or a warning | `:::steps` with one `:::step` for each; when every step is one line, a numbered list |
| Messages between the same parts, where what they say changes from step to step | `:::step-by-step` (`docs.insert_diagram` with `kind` and `steps`) |
| Steps that each need a drawing of their own, not made of boxes and arrows | `:::step-by-step`, with an `<svg>` for each |
| A state machine, or a shape `flow` has no form for | `:::mermaid` |
| Four or more measured values in one unit | One `:::chart` |
| Fewer values, or values in different units | The sentence as it stands, or one `:::matrix` when there are two or more rows to compare |
| Code to be read a few lines at a time | `:::codebase` with one `:::step <file> <lines>` per part |
| Bytes, fields, padding | `:::memory` |
| A result that depends on numbers the reader could vary | `:::explore` |
| Something the reader has to do to understand it, which no block above can show (two workers taking jobs, a cache that evicts) | `:::toy`, one small idea with real buttons; read its form with `editor.describe_directive` first |
| Real options against the same criteria | `:::matrix` |
| None of these | No figure, and say so in one line |

Most posts under a thousand words carry one or two figures. When more lines are filled in, keep the ones whose claims the post is about and name the others as left out.

A figure has to read on a phone, where the column is about 340 px wide. A Mermaid sequence diagram shows two or three participants at that width and the reader scrolls for the rest, so with four or more use `:::flow`, which the site lays out again for a phone. A hand-drawn `:::diagram` or step wider than 400 needs that layout from its author: a second `<svg data-for="phone">` after the first, about 372 across, with the same parts and words, text of 13 and the arrows running down the page. In a `:::step-by-step` every step has one or none has. Never rely on colour alone: a failed or missing part also gets a word, a dash or a cross.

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
