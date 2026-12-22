## Phones: lists that grow, tables you can read, and rows that show where they go on

- All articles grows in place: "Show 10 more" adds to the list instead of swapping the page, months are not repeated, the address keeps how far it is out (`?page=2` is the first two pages) and Back from a post returns to the same row.
- Rows that scroll sideways (topic chips, code, tables, long formulas, project tabs) fade only on the side that has more, and the selected chip is centred. One part, `components/ui/ScrollStrip.tsx`, replaces three fixed masks that faded a row even at its end.
- Tables no longer break words in two: columns are as wide as their text up to 26 characters, and three or more scroll sideways with the first one in place.
- What sticks under the header (the month on All articles, Modes on the Graph) moves up with it when it slides away, in the same time (`lib/slideUnderHeader.ts`).
- Cards and labels inside a post have their spacing back, and a small label sits with the heading below it, on every screen.
- Small pages (TIL, feeds, guestbook, newsletter, status, glossary, changelog) use the same margin and title size as the rest.
- A tapped button lets go: shared hover states apply only where there is a pointer that hovers, and touch gets a short pressed state.
- A topic's first button names the post it opens on its own line, its figures fit a 320px screen, and Topics no longer slides sideways there. Home's cards drop the date where topic, length and state would not fit one line.
- "part 3" never splits over two lines in a title. Cover captions stay inside their cover and leave the smallest ones to the drawing.
- One of each: the wiki shelf loses its second set of tabs and the line that looked like progress, a post's end keeps its own subscribe form and hides the footer's, and Cite no longer repeats Copy link, which has its icon back.
- The 404 and offline cards start at the top, Subscribe in the footer sits level in its field, and the password field's "show" is back inside it.
- The start-post panel's box is `.sp-box`: it shared `.sp-in` with the search field and dressed it by accident.
