# Formulas and covers are drawn by the server

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
On a phone an article's formulas were drawn after the page: the browser fetched KaTeX (270 KB), then its letters, and drew each one. On a
phone slowed four times that took about ten seconds, and moved the text. A library that never arrives leaves TeX on the page, which
happened with diagrams on the owner's iPhone (ADR 2026-12-24-mermaid-drawn-on-the-server). The post's cover was worked out in the browser
as well, so the motif catalogue came with every article.

## Decision
- The Next server draws every formula of a post, a note, a wiki page and a printed series before it answers (`frontend/lib/typeset.ts`),
  and keeps the last 2000 drawings in memory. The API still stores the TeX, so nothing stored changes.
- A browser fetches KaTeX only for a formula that arrived undrawn: a preview, a note that slides in, the editor.
- `lib/formula.ts` is the one way to draw a formula, on both sides. A display formula is cut at the writer's own `\\quad` or `\\qquad`
  into statements that stand side by side, or under each other where there is no room, and may break after a comma as well as after a sign.
- `components/cover/PageCover.tsx` draws an article's cover on the server.
- The editor's actions register themselves (`lib/actions/editor.ts`), so an article does not carry the editor's code.
  `lib/readerBundle.test.ts` fails when a public page reaches it again.

## Why
The page's HTML grows by about 8 KB compressed and its scripts shrink by about 235 KB. The server does no more work than before: ranking
every cover for each request cost more than all formulas do, and that ranking is now kept per post (`lib/cover/defaults.ts`).
Drawing in the API's renderer was rejected: there is no KaTeX in Rust, and the drawing would be stored with each post. Shrinking a formula
that was a little too wide (`lib/formulaFit.ts`) is gone, because it now goes on in the next line.
