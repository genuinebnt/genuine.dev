## A box round boxes in a drawing

- `@box Postgres: jobs, history` in a `:::flow` draws a named box round the ones that live together: the same machine, database or service (board `DrawingAndMedia.html`, third drawing). Up to six, and a box is inside one other at most.
- Such a box holds its own and nothing else, however the arrows run: it takes a run of layers of its own, its members stay next to each other, and other boxes and long arrows are kept outside it. A test tries this on random drawings. Its name goes where no arrow crosses it.
- On a phone a drawing with such boxes is drawn closer together, and the boxes one under another, when it would be too wide.
- In a drawing with these boxes, arrows that come and go at the same side of a box keep apart, and words on arrows move along them until they are clear of each other. Drawings without `@box` come out exactly as before.
- When the drawing is played or follows the text, the box is lit with whatever in it is lit.
- The assistant can draw one (`groups` in `docs.insert_diagram`), and add or take one away (`box` and `unbox` in `docs.change_diagram`), and so can "Ask AI" on a drawing.
- The sample article "What SKIP LOCKED actually does" has two.
