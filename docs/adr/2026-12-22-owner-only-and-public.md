# Public pages carry nothing about readers, subscribers, drafts or backups

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the figures `GET /api/status` returns under ADR 044; the backup rows of the public status page

## Context

An audit of the site signed out found every admin API route refused and no draft in any public response, but a
few owner figures on open pages: the sign-in page showed today's readers and the subscriber count, the status page
showed backup and restore-drill health, `/admin/*` drew the owner's tabs around the "for the owner" page, and every
visitor was offered an "Admin sign in" button they could not use.

## Decision

- What a reader can use stays public. A page or endpoint that needs no sign-in reports nothing about readers,
  subscribers, drafts or backups.
- `GET /api/status` returns database latency and the build. The sign-in page fills the rest from figures any
  visitor can already read: articles, series and the latest title.
- `GET /api/status/history` returns uptime, deploys and incidents. Backups and restore drills are read in the admin.
- Signed out on an owner address, the header is the reader's. The signed-out header offers no sign-in; the footer
  link and the address itself are the ways in.

## Why

None of the removed figures help a reader, and some (a subscriber count, a backup that last failed) are the
owner's to disclose. Trimming the responses, not just the pages, keeps them from anyone calling the API.
