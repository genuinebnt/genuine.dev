# A docked side panel leaves the page a room, and every layout above phone width is measured in it

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The assistant docks as a column and the page is padded to make room. Layouts that asked the window how wide it was did not
see the column: the side rails kept their share of the window (`22vw`), so the middle column took the whole loss (about 420px
on a 1512px laptop, with filter controls drawn over each other), and several breakpoints never fired. Owner: "When i added
assistant … should work correctly in small width".

## Decision
- A side panel that the page makes room for sets one variable, `--side-taken`, and `body` is padded by it. The assistant and
  the answer panel both use it. `--room-w` is the window less it; anything that takes a share of the page takes it of
  `--room-w`, never `vw`.
- The docked column is never so wide that the page gets less than `$room-min` (768px); a window under 1048px keeps the panel
  over the page.
- A layout breakpoint above phone width is `@container room` (or `page`, `gr`, …), not `@media`. Phone rules stay `@media`,
  which the minimum room makes safe. Script that must agree asks `lib/room.ts`, not `window.innerWidth`.

## Why
Fixing each page would leave the next page broken the same way. Measuring the room makes a page beside the assistant lay
itself out like the same page in a narrower window, and changes nothing when no panel is docked. Rejected: always floating
the panel (the owner docks it on purpose); container queries for phone rules too (they pair with touch behaviour and `usePhone`,
and the minimum room makes it unnecessary).
