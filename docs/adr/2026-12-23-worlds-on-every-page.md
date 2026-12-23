# One description of a world dresses every page

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-all-year-scenery and ADR 2026-12-23-festival-tools-and-progress-line)

## Context
The festivals draw on Articles, ⌘K, series, finished posts, the focus timer, the reading line, the assistant and the page that is not found. The owner asked for all of that in each of the eight worlds of the year. Every festival decides for itself which part gets which drawing and how much room it takes; eight more of those would have been the same hundred lines eight times.

## Decision
- `WorldTools` in `lib/festival/worldTools.ts` is the list of what a world draws there: land, what stands on it, a perch for ⌘K, a dead end, a timer, a line, a medal and so on. `worldTools(tools)` turns it into a costume's `dress` for those parts. The type makes a world without one of them fail to compile.
- Sizes, clipping and room are decided there once. A world draws with its foot at 0, 0 and is told how high it may go.
- What a world does not draw: the header's date (a world has no day of its own), anything on the admin, and nothing flies over the page when a word is typed in ⌘K, because the owner found that it blocks the view.
- The layout check opens these pages for two of the eight, since all of them share this code and these styles.

## Why
A default drawing for a missing part was rejected: a world that shows another one's timer looks broken, and nobody would notice that it is missing.
