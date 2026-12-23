# Nothing waits in front of the first page

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (changes where 2026-12-23-the-next-page-is-asked-for-early shows the skeletons of public pages)

## Context
Each public page had a `loading.tsx`. Next puts such a page behind a `<Suspense>` boundary, so on a first visit the document held the
skeleton first and the page after it, hidden, with a script that swaps the two. React does that swap 300 ms after the skeleton was
drawn at the earliest, even when the whole page has long arrived. The longer the page, the likelier it paid: Home, Articles and posts.
Being streamed, a page that does not exist also answered 200 where [IMPLEMENTATION.md](../redesign/IMPLEMENTATION.md) asks for 404.

## Decision
- Public pages have no `loading.tsx`. The first document holds the page and nothing before it.
- `AppChrome` shows the skeleton of a public page that is slow to come after a press (`useSlowPage`, `PageSkeleton`), in the frame of the
  page to come. The router says where it is going inside its own transition, so `useOptimistic` holds that for exactly as long as the
  change takes, whatever a redirect or a second press does.
- Admin pages keep `loading.tsx` with `OnceSlow`. They are drawn in the browser behind the sign-in check, so their skeleton is never in the
  first document, and the editor's needs the owner's styles, which come with its layout.

## Why
The skeletons are an approved board and right for a slow change of page; on a first visit the browser shows its own progress, and the
page is made in 20 to 60 ms. Rejected: resetting React's timer from a script of ours, which leans on names inside React; making pages
short enough to fit before the first drawing, which no long post does.

## Consequences
The old way was a race between the page's last bytes and the first drawing, so it hit some visits and not others. Time until the page is
seen, old and new in turns, with a trip of 150 ms (middle and slowest tenth, ms): a first visit to Articles 962 and 1,065, now 562 and
592; to Home 512 and 888, now 519 and 583. For a returning reader with the processor slowed four times, Home 1,736 and 2,071, now 1,073
and 1,247; a post 1,238 and 1,803, now 983 and 1,129. Short pages (Wiki, Series) gain 10 to 40 ms.
A new public page needs no loading file; one with another shape of skeleton gets a line in `PageSkeleton`.
