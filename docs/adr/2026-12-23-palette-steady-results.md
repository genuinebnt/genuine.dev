# ⌘K results never move once shown: later finds are added below

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the merging of browser and server matches into one ranking (ADR-074)

## Context
⌘K lists what the browser finds within a frame and asks the server for full text, code and meaning, which answers about half a second later. Both were merged into one ranking, so the list was put in a new order under the reader's eyes: "guestbook" listed "Go to Guestbook" first and then eleventh, and Enter at that moment opened something else. The owner reported it.

## Decision
The browser's matches keep their place. `buildGroups` in `lib/search/palette.ts` lists them first, and what the server finds goes below everything shown: on the end of the last group when it is of that kind, else in a group of its own ("More posts"). A kind still shows at most five rows under All. Reciprocal rank fusion ranks the later finds among themselves.

The titles the browser searches are fetched with the palette's script, while the page is idle. Titles that still arrive after the first rows are added below too.

## Why
A match on a title, a tag or a command's name is the strongest there is, so the first rows were already the right ones. Waiting for the server before listing anything would make every search half a second slow. Keeping only the first row in place would still move the others.
