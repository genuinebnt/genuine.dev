# Where the time of a visit went

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
A slow page can be the distance to the server, the server's work, the database, the page's scripts or its drawing. Analytics → Server
only knew the API's own time, so "is it us or the network?" had no answer, and nobody saw what a reader waited for.

## Decision
- **Every API answer says what it took.** `Server-Timing: total;dur=…, db;dur=…` goes on all of them (`infra::timing`). The names are
  generic because public answers carry them too. Database time is added up from sqlx's own events by one tracing layer, so no query
  is wrapped; statements side by side count once.
- **A page made on the server says so too.** `timed` (`frontend/lib/speed/timed.tsx`) wraps each reader's page: a page that streams
  answers before it is ready, so its headers cannot.
- **The browser measures one visit from the press, or from arriving, until the page can be used** (`lib/speed/recorder.ts`), and
  splits it (`lib/speed/visit.ts`) by walking back along the requests that held it up. The parts add up to the whole wait:
  connecting, network, server, database, page code, drawing. Requests that waited for each other are counted as trips.
- **One report goes out when the page is left**, to the beacon that already counts views. The server refuses numbers that cannot be
  real, browsers nobody sits at, and pages whose address is a secret (`/r/…`, `/newsletter/…`).
- **A `page_speed` row says nothing of who.** No address, no visitor number, no browser name and no link to `page_views`. The steps of
  a visit are emptied after 30 days, the row goes after 90 (`page_speed::forget_old`).
- Analytics → Speed reads it, with an Overview and a Log; the admin's header shows the server and the network of a question asked every
  30 seconds while the tab is seen. Four insights (`infra/insights/speed.rs`) say when it is distance, requests in a row, a slow
  network or a slow server, each only from its own evidence.
- The site never names where its server is: that can change, and each country's trip is measured.

## Why
- The browser's own `Server-Timing` support puts both clocks in one entry, so network time is a subtraction and not a guess.
- A tracing filter for each layer was tried first and took about three times the time: every span is filtered again each time a future is
  polled. One `event_enabled` layer leaves an article's answer at 1.95 ms and adds at most 1% of processor time.
- Percentiles kept per day instead of rows would save space, but could not be narrowed by page, country and device afterwards. 90 days of
  rows without steps are small.
- An outside service would see readers' addresses.

## Consequences
- A new page for readers is wrapped in `timed`; `lib/speed/timed.test.ts` fails otherwise. A request for a page's content goes through
  `askApi`, which notes the database time.
- A new kind of page gets a name in `domain::page_speed::PAGE_KINDS`, or it is counted under "Other pages".
- Times from another site's files are only their beginning and end, so all of it counts as network.
