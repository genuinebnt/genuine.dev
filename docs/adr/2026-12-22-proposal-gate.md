# Proposals are judged on the rendered HTML

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
§25 asks for a directive allowlist on proposals. The owner writes raw HTML and `:::svg` freely, the renderer passes both
through, and some directive arguments are written into the page unescaped, so an allowlist of Markdown node kinds alone
would not stop a model from adding script.

## Decision
`render::proposal::problems(before, after)` renders both texts with the site's renderer, reads every tag of the HTML, and
returns what `after` adds that runs script or loads from another site, plus unknown and page-only blocks. Every path that
offers a model's Markdown calls it; the editor runs the same code as WASM.

## Why
One walk over the output covers every directive, argument and raw HTML block, including ones added later. Walking the
comrak AST was rejected: it sees raw HTML only as an opaque string and nothing that a directive renderer writes.
Sanitizing the output instead was rejected because it would change the owner's published posts. A picture from another
site is refused too, which also stops an owner asking the assistant to add one: they can paste the address themselves.
