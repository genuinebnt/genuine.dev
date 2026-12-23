# Public pages may be kept near the readers, and go the moment something changes

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
Every page is made per request, because the root layout reads the nonce of the page's script rule. So each visit pays the whole way to
the server: with a 150 ms trip, 200 to 290 ms before the first byte. Cloudflare already stands in front of the site, and kept nothing.

## Decision
- Pages and answers that are the same for every reader are marked for Cloudflare to keep, by a header only it reads. The lists of what
  is kept are short and explicit; everything the API answers beside them now says `no-store`.
- Nothing is kept without a way to clear it: the mark needs the same settings as the clearing.
- Postgres triggers say when something public changed, and all copies are cleared then. [EDGE-COPIES.md](../EDGE-COPIES.md) has the whole.
- A kept page is kept with its nonce, so its readers share that nonce until the page is made again.

## Why
- **Building pages ahead of time** (Next's static pages) would also shorten the server's part, but such pages have no nonce, so the script
  rule would have to allow inline scripts. It would shorten 40 to 80 ms of the server and none of the way.
- **A second server near the readers** costs money and a copy of the database.
- **Only a short time to keep, and no clearing** would show an old post after an edit, and a small site's copies would mostly be gone
  before the next reader.
- **Triggers and not calls in the code:** the admin, the assistant's tools, the scheduler and the importers all write; a call could be
  forgotten in the next one.
- **Clearing everything and not single pages:** Cloudflare's free plan allows 25 requests at once and 5 more a minute, and one
  change shows on many pages.
- **A shared nonce:** the nonce stops markup that slipped into a page from running. Such markup comes with the content, is in the page
  when the page is made, and cannot know the nonce made at that moment; this stays true for a kept page. What is lost is one thing: who
  can already make a page write an attacker's words into itself in the browser could look the nonce up first. No page builds markup from
  its address, and pages of the admin are never kept.

## Consequences
A new public table needs a trigger, a new public page or answer has to be named. The data Next fetches for a change of page is not kept;
that wait is shortened by asking early (ADR 2026-12-23-the-next-page-is-asked-for-early). Back brings a public page back at once,
because its header no longer forbids the browser to hold on to it.
