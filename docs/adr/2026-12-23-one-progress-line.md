# One progress line, with the theme's layer inside it

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the places named in ADR 2026-12-23-festival-tools-and-progress-line (the line there was only the header's and ⌘K's)

## Context
A theme dressed `.hdr > .hd-prog` and a line made for ⌘K. Zen, the contents rail, a phone's reading bar, the companion and listening each drew their own bar, the admin was left out on purpose, and the phone editor's bar had no layer for drawings. The owner saw lines that differ from place to place as soon as a theme is on.

## Decision
- `components/ui/ProgressLine.tsx` is the only thing that shows how far someone is: `PageLine` goes along with the page, `ProgressLine` shows a figure of its own. `driveLine` (`lib/progressLine.ts`) writes the values both use.
- The line brings its own `FestivalLayer`, so a place that uses it is dressed without doing anything. `lib/festival/page.ts` finds it by its class, `.k-line`, on every page and in the admin.
- A place decides where the line lies and how thick it is. It does not decide its colours, its motion or what a theme does to it.
- How much of something is done (a card, a row, a quota) is a `Meter`. A theme sends nobody along a meter: a list of twelve posts would have twelve sleighs.

## Why
Naming each place in the festival code was rejected: it is how the places came to differ. The admin was left out because it is a place to work, but the line there moves only when the owner scrolls, and one that is bare on half the site looks broken.
