---
name: article-blocks
description: How to choose, write and check the `:::` blocks in a post. Load before proposing or changing any directive block; the registry, not memory, supplies the arguments.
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
1. Decide what the reader needs first, then the block. Plain paragraphs are the default; a block earns its place when the content has a shape that prose hides (a warning, a sequence, a comparison, a branch the reader may skip).
2. Call `editor.describe_directive` with the directive's name before writing it, every time you are not looking at a copy of its entry from this run. Never invent a directive or an argument; an unknown name comes back with the nearest real one.
3. Pick by `when_to_use`. If two blocks fit, take the one whose `fallback` reads best as plain Markdown: feeds, print and cross-posts get only that.
4. Write the opening line with the arguments in the order the entry lists them, then the body the `syntax` describes. Put child blocks inside their parent, never on their own.
5. Satisfy the entry's `a11y` line in the same proposal: a caption, a title and description, a text equivalent. A block without it is not finished.
6. Propose the change with `docs.replace_text` so the owner sees the same diff the editor would show, then call `editor.audit_access` on the draft before saying it is ready: it lists images and figures with no text alternative, motion with no reduced-motion path, anything that can flash, colour literals and labels too faint to read.

## Red flags
- A block used for decoration because it looks good. Three callouts in a row is a paragraph with a costume.
- An argument you did not read from the entry.
- A moving block (`animates` in its entry) with no way to stop it, or a post where several move at once.
- A block that only works with the visual: read its `fallback` and ask whether the post still makes sense.

## Verification
Every directive in your proposal was described by `editor.describe_directive` in this run, its arguments follow the entry's order, its `a11y` line is met, and `editor.audit_access` reports nothing new for the draft.
