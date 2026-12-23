# Scenery for the whole year is a costume a reader picks

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none (adds to ADR 2026-12-23-festival-drawings and ADR 2026-12-23-festival-scenes-know-the-reader)

## Context
The owner wants the site to be able to dress up outside the festivals too: Fantasy quest, Space opera and Retro arcade (board `docs/redesign/Refresh59-All-year-scenery.html`). They have no dates, a reader chooses them, and a festival can fall on the same day.

## Decision
- The three are costumes like the festivals (`lib/festival/{quest,space,arcade}/`), drawn by the same engine. `html[data-festival]` and `/?festival=<name>` name them the same way.
- What shows between the holidays is one choice, **scenery**: one of the three, `seasons` (winter, spring and autumn in their own days) or `plain`. The owner's is `between` in the `festivals` settings blob and starts as `seasons`, so nothing changes until somebody picks.
- Where the owner lets readers choose (ADR 2026-12-23-scenery-is-the-owners-choice), a reader’s own choice is kept in their browser (`sceneryPick`, `lib/scenery.ts`) with one switch, whether holidays show. The server never learns it.
- One function decides (`outfitOn` in `lib/festivals.ts`): a holiday shows over any scenery for its own days, then the scenery is back by itself. The long seasons are scenery and give way to another one. The owner's "Festival touches" switch stops the holidays and seasons, not scenery without dates.
- Scenery stays on the public pages. The admin is dressed only by festivals (ADR 2026-12-23-festival-parts-of-more-pages): it is a place to work, and a pick for the whole year would never leave it.
- The boot script makes the same choice before the first paint. A test holds the two together for every pick and setting.
- `Look` also carries `series`: how many series the reader finished and how many posts those have. Only the space scene asks, because each finished series is a planet reached, and only then is `/api/nav` fetched for it.
- The arcade scene shows how many posts are finished, as such games do. That is the one exception to "it never shows a count"; it never says how many are left.

## Why
A second system beside the festivals would have needed its own layers, phone view, settings and checks for the same kind of drawing. Letting the shorter one win, as between festivals, would have hidden a reader's own pick for three months of winter. Hiding holidays behind the pick would have taken Christmas from everyone who once chose a theme.
