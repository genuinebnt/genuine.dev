# One frame for the six Extras pages, and a term's sentences read from the posts

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The glossary, guestbook, short notes, changelog, newsletter archive and feeds were six narrow columns with a small heading each and no way between them. The owner approved one design for all six (board `redesign/Refresh53-Extras-pages.dc.html`) and asked for them under Explore.

## Decision
- `components/extras/ExtrasPage.tsx` draws the shared frame: title, one large number, the switcher and the page's colour. `styles/_extras.scss` holds the six pages' styles. Rows open in place with `Fold` and `useOneOpen`.
- `GET /api/extras` counts what the switcher shows, in one request. A count is of published documents and approved notes only.
- `GET /api/glossary/appearances` returns, for each term, the published posts that use it, newest first, each with the sentence where it first does. It is worked out on read from `body_markdown` (which posts) and `body_html` (the sentence, so code, tables, headings and fact pills are never quoted). There is nothing to store or keep in step.
- `GET /api/til` also carries each note's `body_html`, so a note opens in the list.
- The glossary, guestbook, short notes and changelog belong to the Explore area of the header. A switched-off one is hidden by `_features.scss`.
- What a reader has seen stays in their browser: their own note waiting to be read (`guestbook-pending`) and the last look at the changelog (`changelog-visit`). The server learns nothing new about a reader.

## Why
Computing appearances on read costs one pass over the published posts, on a page that is rarely open, against a table that would need updating on every publish, rename and unpublish. Rejected: matching terms in the browser, which would send every post's text to the reader; and a fifth header area for these pages, which would crowd the bar and the phone dock.
