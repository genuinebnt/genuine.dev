---
name: svg-for-articles
description: What a drawing in a post must be: a small SVG in the site's colour tokens, with meaningful ids, a title and a description. Load before proposing, pasting or judging an SVG for a post.
tools: [editor.audit_access]
---
# SVG for articles

## Overview
A drawing in a post is an SVG written inside a `:::svg` block. The site has a deterministic cleaner (`render::svg`, offered in the editor as the `clean-svg` tool) that turns a pasted drawing into a small, safe one in the site's tokens. What it does is the standard to meet; what it will not guess, it reports. A model only ever names and describes: it never writes the markup the page runs.

## When to use
- The owner pastes or asks for a diagram, an illustration or an icon in a post.
- Judging an SVG that is already in a draft.
- Not for the `:::diagram`, `:::diagram-sequence` or `:::mermaid` blocks, which are described by `article-blocks`.

## Process
1. Prefer a registry block to a hand-drawn SVG when one fits; a drawing is the choice when the idea is a picture.
2. Keep the elements and attributes to the allowlist the cleaner enforces. Script, embedded HTML, event handlers, CSS and references outside the drawing do not survive a clean, so do not rely on them.
3. Colour comes from the site's tokens (the theme variables), not literals, so the drawing follows light and dark and the topic accent. The cleaner maps a literal to the nearest token and reports a colour with no close one; accept its report rather than guessing.
4. Give the parts semantic ids a post can animate or refer to (`node-producer`, `node-queue`, `edge-producer-queue`), not the generated ids an editor exports.
5. The drawing needs an accessible name (`<title>`) and a description (`<desc>`) that say what it shows, in the owner's words. You may propose the wording; the owner accepts it.
6. Motion belongs to CSS the page controls, honours reduced motion, never loops without a way to stop it and never flashes more than three times a second. Gradients, filters and masks are reported by the cleaner, not silently kept.
7. Run `editor.audit_access` on the draft: a figure with no text alternative, motion with no reduced-motion path and colour literals are exactly what it lists.

## Red flags
- A drawing pasted from a design tool with its metadata, empty groups and exported ids still in it.
- Colours as hex literals, or a drawing that only reads on a white page.
- A `<title>` that repeats the caption word for word instead of saying what the picture shows.
- Anything that moves for more than a few seconds with no pause.

## Verification
The cleaner's report has nothing left unexplained, every part a reader needs has a meaningful id, the SVG has a title and a description the owner accepted, and `editor.audit_access` shows no new issue for the draft.
