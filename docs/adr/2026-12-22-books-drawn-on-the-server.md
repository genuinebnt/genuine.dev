# EPUB books are laid out and drawn on the server by a crate of their own

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: 076 (the EPUB half; PDF is still the browser's print dialog)

## Context
The first EPUB kept what survived a tag filter: every drawing, chart and image was dropped, Mermaid and LaTeX came out as source,
code lines ran together with their numbers, and tabs, step players and code projects lost all but what was open. An e-book reader
runs no scripts, so whatever the site draws in the browser has to be drawn before the file is made.

## Decision
`backend/crates/book` turns stored `body_html` into an EPUB 3 file, with no IO: the caller passes the pages and the bytes of their
images. It serves `/api/series/{slug}/epub` and `/api/posts/{slug}/epub`.

- **Nothing to press.** Controls are left out and what they hide is laid out in order: every step of a player with its caption, every
  tab under its name, every file of a project after its walkthrough, sliders at the setting the article opens with. A link under such
  a figure opens that spot on the site.
- **Drawings are files.** An SVG becomes a self-contained picture through `usvg`: colours written out, words as outlines, animation
  replaced by its last frame, on a light card. It looks the same on white, sepia and black pages, and a double tap enlarges it.
  Mermaid is drawn by `merman`, formulas become MathML through `math-core`, charts and memory layouts are redrawn from their HTML.
- **The reader owns the page.** Text sets no colour or font except code, whose colours read on white and on black.
- **Kept, not remade.** `infra::books::BookShelf` makes one book at a time off the async workers and keeps finished ones (24 MB),
  under a key that changes with any part's `updated_at`, so a book can also be the same bytes twice.

## Why
Drawing in a headless browser would match the site exactly, and needs a browser in the image and hundreds of megabytes to run, in an
API held to 256 MB. Keeping inline `<svg>` with CSS variables would be smaller, and shows black boxes in readers that do not resolve
them and pale lines on a black page. `mermaid-rs-renderer` compiles faster than `merman` but dropped messages and misplaced nodes in
charts the seed posts use. `merman` is built without optimisation in release: 1.5 minutes instead of 7.7 for a cold build of the
crate, at about 10 ms a chart.

Not checked in Apple Books or on a Kindle: the files pass EPUBCheck and were looked at in Chromium laid out as phone pages.
