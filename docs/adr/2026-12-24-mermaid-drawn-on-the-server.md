# Mermaid drawn on the server

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: the drawing of Mermaid in [books drawn on the server](2026-12-22-books-drawn-on-the-server.md), which the renderer now does

## Context
Every article carried its charts as Mermaid source, and the reader's browser loaded Mermaid (ten files) to draw them. On the
owner's iPhone those files were asked for and never came, in every article and every time. The cause was not found: neither the
service worker, nor copies kept at the edge, nor `requestIdleCallback` was it, and no other browser showed it. Where it did
work, the chart appeared seconds after its paragraph.

## Decision
- The renderer draws `:::mermaid` with `merman` (`backend/crates/render/src/mermaid.rs`), and `body_html` holds the finished SVG.
  Readers load no drawing library.
- The colours and the font are the page's CSS variables, so one drawing serves every theme and accent.
- A chart too wide for a phone has a second layout: a row of boxes runs down, and a sequence has its lifelines close together. The
  column decides which shows, as for `:::flow`.
- A chart that cannot be drawn is shown as it was written and reported on its line in the editor.
- The editor still draws with Mermaid itself, as the text is typed: the `charts` feature is off in its WASM build. Drawing there
  with `merman` too would add it to the module every editor session downloads.
- Books take the drawing from the page like any other figure.

## Why
All 71 charts of the site were drawn both ways and compared in the light and dark theme: the same boxes and arrows, laid out by
another algorithm, so some lines run differently. Mermaid in a headless browser on the server would match exactly and needs a
browser in the image. Two drawings per chart, light and dark, would not follow the reader's accent.

The drawings add about 8 KB to a page for a plain chart and 30 KB for one that needs Mermaid's own style sheet (a loop, a wrapped
sequence), before compression.
