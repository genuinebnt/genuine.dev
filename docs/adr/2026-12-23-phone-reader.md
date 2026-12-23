# A phone reads in its own frame, made of the desktop's parts

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
The owner asked for the site on a phone to behave like a proper reader, and to be "the desktop ui but if it was created as a mobile app first" (board `docs/redesign/Refresh55-Phone-app.html`, approved the same day). The phone had the desktop's page with its columns dropped, a header that stayed, and a floating pill holding a dozen unrelated tools.

## Decision
`components/reader/` is the reader's frame on a phone, and it adds no second copy of anything. The side panels a finger brings in are the same two elements a desktop shows as columns: `useSideDrawers` lifts them into the top layer while they are used and gives them back after. One number, the page's place in pixels, positions both panels, the page and the scrim, so a drag, a button and Back all end in the same state.

Whether the bars show is one pure step function (`lib/readerChrome.ts`), and where the reader is comes from one source (`lib/scrollProgress.ts`), which ends at the element marked `data-reading-end`.

The renderer decides which tables a phone shows as entries (`table_frame` in `backend/crates/render/src/html.rs`), because it has the whole table and can write each column's name beside its values. The style sheet only chooses between the two forms.

Styles that rearrange other files' parts for a phone live in `_phone-reader.scss`, `_phone-article.scss` and `_phone-look.scss`, which the class lint treats as layers, like `_responsive.scss`.

## Why
A separate phone page would have been simpler to draw and would have drifted from the desktop within weeks. Measuring tables in the browser was rejected: it moves the page after it is drawn, and does nothing in the feed or without JavaScript. Scrolling wide tables sideways was the old answer, and it hides the columns that carry the point.
