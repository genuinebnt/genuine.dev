# Festivals dress a series, a finished post and the admin

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-drawings)

## Context
Festivals stopped at the reader's pages and at parts that never change. The owner approved touches that follow what a reader has read, on a series and at the end of a post, and a light version in the admin, for Christmas first and the other eight after it.

## Decision
- `PartKind` (`lib/festival/costume.ts`) has five more kinds: `parts` (the list of a series), `medal` (a finished post), `heading` and `calendar` (the rows the titles of the Library and the calendar stand in) and `day` (the festival's own day, `Costume.day`). A costume that has no drawing for one returns `null`.
- `Part` says what those need: `rows` with which parts are read, `room` for the empty stretch beside a title, and `fresh` for a post finished just now.
- `Drawing.arrives` is something that comes once and then stays. It plays only for a post finished just now; on a later visit, or with animation off, it is there from the start.
- The admin has its own list of parts (`ADMIN_PARTS`), and nothing there moves. Tables, charts, side panels and the text being written are not on the list, and typing does not measure the page again.
- What stands beside a title is on a strip of ground (`lib/festival/shelf.ts`) that every festival can use. Where a title leaves less than 340 px, as on a phone, there is none.

## Why
Finding the parts by a list for the admin, rather than reusing the readers' list, makes a new admin card plain until somebody decides otherwise. Motion in the admin was left out because it is a place to work.
