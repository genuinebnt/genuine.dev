# The admin wears what the reader's pages wear, and stands still

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the admin's part of ADR 2026-12-23-festival-parts-of-more-pages ("side panels are not on the list")

## Context
In the admin only the header, small tiles, the Library's filter bar and the calendar's tiles were dressed, and two titles had a scene. The owner missed the rest: "Admin pages are missing lot of theming stuff thsts in reader pages".

## Decision
- `ADMIN_PARTS` (`lib/festival/page.ts`) names every panel with an edge as a `card`, so all festivals and worlds draw on it with what they have. No new kind of part.
- Every title has a scene by area: `heading` in the Library, `calendar` for Calendar, Author tools, Extend, Screens and Settings, `shelf` in Analytics.
- `roomIn` (`lib/festival/room.ts`) finds the ground itself: the nearest card under the row, whatever the page is made of. Words, tabs and boxes in the row or above that card make the room smaller; a row that has broken into lines has none. A card a scene stands on takes nothing else that is tall. `room.free` is the width without the limit of one close group.
- A column that stays put while the page scrolls brings a `FestivalLayer`, as on the reader's pages.
- Still plain: buttons, tables, charts and the text being written. Still nothing moves but the assistant's sign that it is working.

## Why
Naming the ground in a selector per page was how it began, and it left the scene on Extend in the air over a paragraph. Measuring costs a few boxes under the title, once per dressing. A lighter look for the admin, such as snow on every other card, was rejected: a card left out reads as a mistake.
