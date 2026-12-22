## Editor: long posts type as fast as short ones
- A key press in a 400-block post took 144 ms to show (p50, production build, sandbox) and now takes 32 ms; a 20-block post went from 64 ms to 32 ms. Seven tenths of it was the cover picker, which read the whole post on every key to rank its suggestions.
- `CoverSelector` ranks covers when typing settles, with the text the preview already uses, not on every key.
- `lib/cover/suggest.ts` finds terms through an index of word starts (`WordStarts`) instead of one regular expression per term over the whole text; the counts are the same and it is about five times faster.
