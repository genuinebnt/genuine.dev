# The gateway answers when the site cannot, and closes it for maintenance

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (builds on 2026-12-24-deploys-without-a-gap)

## Context
When the API or the page server is down, readers got a 502 from the gateway, and Cloudflare puts its own page in place of a 502 or a 504. Its
own setting for other error pages is not in the free plan. The owner also wanted a page for planned work, and both in the theme that is on.

## Decision
- **One page, `gateway/unavailable.html`, given by Caddy as a 503** with `Retry-After` and never kept. It looks by itself whether the site is
  back and then opens what the reader asked for. `/api/*` gets the same as JSON.
- **The API leaves notes for the gateway** in a folder both mount (`infra::gateway_notes`): `closed.json` is there only while the site is closed,
  `festivals.json` holds what decides the theme. The setting `maintenance` stays the only truth; the notes are looked over every five seconds,
  which also opens the site at its time.
- **While `closed.json` is there the gateway closes everything but** the admin, the API, uploads and scripts, and a browser with the owner's
  sign-in cookie. The cookie is not checked: it opens nothing but public pages.
- **The theme is drawn by the site's own drawing code**, built by itself into `/_next/static/backup/` and left with the gateway like every build
  file. No pictures are exported, so a theme that changes changes here too.
- **The service worker keeps the page and today's drawing** for when the whole server is gone, and gives a saved article before either.

## Why
- A flag only the API or the page server knows cannot close a site whose API and page server are stopped, which is when it is needed.
- ADR-164 refused a maintenance flag because a crashed deploy would leave it on. No deploy sets this one; the owner does, and can set its end.
- 44 finished pictures (22 themes, light and dark) would have to be made again after every change to a theme.
- A Cloudflare Worker would also cover new readers while the whole server is gone. It is an account's own code in front of every request and has
  to be set up by hand; the owner chose to go without.
- The assistant has no tool for it: closing the site is the owner's own press.
