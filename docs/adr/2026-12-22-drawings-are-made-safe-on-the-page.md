# Drawings are made safe on the page, and otherwise left as drawn

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the "not done: sanitizing in the renderer" part of 2026-12-21-svg-cleaner-and-sanitizer

## Context
`:::diagram`, `:::svg` and each step of a `:::diagram-sequence` put their SVG on the page as written. A drawing copied from
elsewhere or written by a model could carry a script that runs in the owner's signed-in browser. `:::safe-svg` already
cleaned its drawing, but it drops CSS and forces a role, which would change published posts. The owner asked for the cleaning
with every existing drawing compared before and after.

## Decision
`render::svg::publishable` runs the same allowlist as `:::safe-svg` in a second mode, `Css::KeepSafe`, and every block that
holds a drawing publishes only what it returns. It keeps the drawing's `<style>`, class names, inline styles, `data-*` and
`aria-*` attributes and the exact spaces of its labels, and takes out scripts, handlers, embedded HTML, links and references
out of the drawing, animations of an address or a handler, and CSS that could load something. The source is not changed. Each
removal is a diagnostic on the block's line, so the editor says it. A body that is not well-formed SVG is not shown and is
reported. The animation card's preview frames go through the same pass.

A model's proposal is judged on the page before anything is taken out (`MarkdownRenderer::as_written`), so a proposal that tries
to bring a script in is still refused, not quietly cleaned.

## Why
Sanitizing at render time covers posts already written, feeds and the editor's preview with one change, and keeps the owner's
source. Two modes of one allowlist cannot drift apart. The tests read the result back with an HTML parser (`scraper`, a test
dependency only), because what a browser builds is what must be safe.

Checked on 2026-12-22: 468 drawings on the public pages and 383 in the seed posts and docs give the same DOM before and after,
attributes and spaces included.

Rejected: turning `:::diagram` into `:::safe-svg` (it drops the reduced-motion CSS the editor itself adds); an HTML sanitizer
crate in the editor's WASM (a second, larger parser for the same job).

Left: a drawing's CSS can still restyle the page around it. It cannot load or run anything.
