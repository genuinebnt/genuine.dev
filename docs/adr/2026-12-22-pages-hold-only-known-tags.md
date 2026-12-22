# A rendered page holds only known tags and attributes

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Raw HTML in a post's Markdown went to the page as written, and so did a Markdown link with a script address. A `<script>`, an
`onerror` on an image or a pasted embed therefore ran in the browser of everyone who opened the post, the signed-in owner
included. Text reaches a post from imports, from a model and from pasted sources, so the page cannot rely on who wrote it. No
published post uses an embed.

## Decision
`render::page::make_safe` is the last step of every render, on the finished HTML, whatever wrote it. It reads tag by tag against
lists of elements and attributes:

- A tag that is not on the list is shown as the text the author typed: scripts, iframes and other embeds, forms, `<meta>`,
  `<base>`, `<math>`, and a type parameter written outside a code span, `Vec<T>`, which used to vanish.
- An attribute that is not on the list is taken out: event handlers, and an address that is not `http`, `https`, `mailto`, `tel`
  or a place on this site (a picture may also be `data:image/`).
- CSS, in a `<style>` or a `style`, stays unless it could load something from elsewhere.
- Harmless HTML (`<br>`, `<kbd>`, `<details>`, tables, `<video>`) passes byte for byte.

Each thing stopped is a diagnostic on the line where the source first has it, so the editor says so before publishing.

## Why
One pass at the end covers the blocks, their fields, raw HTML and every block added later; checking each source of HTML would
miss one. A tag the pass does not know is never copied and every other `<` becomes `&lt;`, so what the browser finds does not
depend on two parsers agreeing on nesting. The judge in the tests is another parser, `html5ever` through `scraper`: 27 known
attacks in seven places each, the fields of every block, and random arrangements of markup, read back twice because scripts of
the site write parts of a page back.

Checked on 2026-12-22: the 135 rendered bodies of the public pages (9.5 MB) come out the same, with no part stopped, in 15 ms per MB. In
Chromium 21 of 43 attack pages ran a script as written and none after the pass.

Rejected: `ammonia` in the renderer (it removes and does not show, reformats every page, and adds its parser to the editor's
WASM); refusing to save such a post (the author loses text); a switch that lets embeds through (a block with a fixed list of
sites is the safe way, when one is wanted).

Left: raw HTML can still use the site's own class names, and its CSS can restyle the page.
