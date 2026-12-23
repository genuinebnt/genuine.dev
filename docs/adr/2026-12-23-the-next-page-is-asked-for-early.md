# The next page is asked for before the press, and shown without a stop on the way

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to 2026-12-22-page-transitions)

## Context
A reader far from the server waits 150 ms or more for one trip there and back, whatever the server does. Measured with a trip of
150 ms added, a change of page took 400 to 580 ms from press to drawn. Three things made it that long:

- The page was asked for only after the press. What `ReadAhead` and Next's own prefetching fetched for a page that is made per
  request was its loading skeleton and not the page.
- The skeleton then showed at once. React keeps a fallback it has shown for at least 300 ms, and waits for a running view transition
  before the next one, so a page that came after 160 ms was shown after 450.
- Nine pages had their own `<Suspense>` around the whole screen, for `useSearchParams`. It showed its (mostly empty) fallback while the
  screen's code loaded, with the same 300 ms. Only a page built ahead of time needs that boundary, and every page here is made per
  request.

## Decision
- `components/motion/PageLinks.tsx` fetches the whole page (`WHOLE_PAGE`) once the mouse or the focus has rested on a link for 60 ms, or
  a finger touches it. It does nothing for readers who save data or are on a slow connection, like `ReadAhead`. Fetched pages are kept
  for a minute (`staleTimes` in `next.config.mjs`).
- (Public pages since then: 2026-12-23-nothing-waits-in-front-of-the-first-page.) Every `loading.tsx` wraps its skeleton in `components/motion/OnceSlow.tsx`, which suspends for the first 300 ms of a navigation. React
  then leaves the page one came from in place, and goes straight to the next one if that arrives first. `instrumentation-client.ts`
  starts the wait, so it holds for ⌘K and for code that calls the router as well as for links.
- A page's screen has no `<Suspense>` of its own.
- Plain links in an article's text change the page in place, where they loaded the whole site again.
- The editor asks for a post, its pending changes and the renderer together, where each waited for the one before.

## Why
The trip itself cannot be made shorter from here; it can start sooner and happen once. Rejected: removing the skeletons (they are an
approved board, and right for a page that is really slow); fetching every link on a page (each costs the server a page nobody may open);
`content-visibility` on an article's blocks, which makes laying out a long article cheaper but moves anchors and kept scroll positions.

## Consequences
With the mouse resting on the link first, a list is drawn 77 to 84 ms after the press and a long article after about 210, with the
150 ms trip in place. A finger gives no such warning, so there the trip still counts: 250 to 400 ms.
A page may be up to a minute old when it is opened from a link that was reached for earlier. A new page needs `OnceSlow` in its
`loading.tsx` and no `<Suspense>` around its screen.
