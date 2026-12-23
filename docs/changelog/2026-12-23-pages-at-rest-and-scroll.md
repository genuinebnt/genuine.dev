## Articles insights with the page, calm pages at rest, and smoother scrolling
- Articles: the owner's insights are part of the page that arrives instead of a request after it, so nothing waits and nothing moves down. A browser in another time zone than the cards were written for still asks once.
- Articles: topics, pages and filters change the list at once, without asking the server for the page again. The tile with the year's bars keeps its height from the start.
- The API reads an insights surface in fewer queries, side by side, and gathers a refresh's numbers in two groups at once.
- Live dots, skeletons and the coloured lines are moved by the graphics card; every endless loop rests off screen (`lib/loops.ts`), and lit words move in 16 steps a second. The page no longer works while nobody touches it (ADR 2026-12-23-loops-on-the-graphics-card).
- Ten rules with `:has()` no longer make the browser restyle the whole page, the place of what sticks under a phone's header is no longer a property of the whole document, and the stylesheet test catches the next one.
- What follows the scroll measures together and changes together, once a frame (`lib/pageFrame.ts`). Reading progress and the place to come back to are stored when a scroll ends.
- The graph draws 30 times a second while only its dashes and halos move.
- `npm run perf:audit` measures 22 screens at two widths: loading, work at rest, scrolling and what is not run by the graphics card.
