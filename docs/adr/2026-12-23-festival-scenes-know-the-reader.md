# A festival's scene knows what the reader has read and what time it is for them

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-drawings)

## Context
The owner wants Home's scene to grow by one small thing for each post finished, and to follow the reader's day. Until now a drawing knew only the theme's ground and whether it is light.

## Decision
- `Look` (`lib/festival/look.ts`), which every drawing starts from, also carries `finished`, the number of posts and wiki pages read to the end, and `time`, the part of the reader's day (`lib/festival/timeOfDay.ts`). A scene that uses neither is unchanged.
- Both come from the reader's own browser: `lib/readHistory.ts` and its clock. Nothing is sent to the server, and the page the server sends is the same for everyone.
- `components/Festival.tsx` draws Home again when either has changed: on the hour, and when the page is looked at again.
- The theme decides between day and night, and the clock only which part of it. A reader in the dark theme at noon sees night.
- A scene is complete with nothing finished, and stops growing at some point; it never shows a count.

## Why
Following the clock alone would have put a bright sky behind a dark page. A count of what is missing would turn a decoration into a task.
