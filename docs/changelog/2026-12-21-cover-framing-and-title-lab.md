## Covers fill and centre their card; the title lab asks better

- Each cover animation is cropped to where it actually draws (measured over a whole cycle and eight seeds, `motifs/fit.generated.ts`), so art that floated small and off-centre now fills the card; `npm run covers:fit` re-measures, and `cover.test.ts` fails a motif with no measurement.
- BST cover no longer draws an ascending run as a bare diagonal chain; Arc count and Drop order keep a dashed outline of what was freed instead of going blank for a third of the cycle.
- Cover review tools repaired and extended: the contact sheet rendered empty frames since covers loaded lazily and still drew the retired read chip; added `strips.mjs` (filmstrip per cover), `metrics.mjs` (near-empty time, frame use) and `fit.mjs`.
- Title and hook lab: the prompt now asks for five different angles, names the real thing in the post, bans filler words, and sees the headings, both ends of the draft, tags and the author's other titles for voice; "Ask for five more" no longer repeats earlier titles, and titles that fit a search result are listed first.
