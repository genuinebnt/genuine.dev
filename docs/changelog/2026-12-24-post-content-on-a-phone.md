## A post opens faster on a phone, rests while it is read, and its tables and formulas fit
- Formulas and the cover are drawn by the server, so they are there with the text (`lib/typeset.ts`, `cover/PageCover.tsx`). An article's scripts went from 678 KB to 442 KB: KaTeX, the cover catalogue and the editor's code no longer come with it. `lib/readerBundle.test.ts` keeps it so.
- On a phone, the cover, the progress line's figure and a theme's drawings rest four seconds after the last touch while an article is open (`lib/readingRest.ts`). Standing still costs nothing now, where the Christmas theme kept the processor about 70% busy on a phone slowed four times.
- Style rules that made a browser restyle the whole article for one new element are gone (`* + *`, `div + div`, an inline `touch-action`).
- The server spends about 35 to 60% less time on each article: the ranking of default covers is kept per post.
- A table that becomes cards on a phone puts a column's name beside its value only if every name is short, else above it, and in the text's own font. The renderer measures the names (`data-names`; RENDERER_VERSION 47).
- A long name in a `:::stack` breaks after `_`, `.` or `::`, not in the middle of a word.
- A formula wider than its column goes on in the next line, on a computer too. On a phone 41 of 73 formulas ran past the edge, now one does.
