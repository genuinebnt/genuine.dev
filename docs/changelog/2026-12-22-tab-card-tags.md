## Cards inside tabs no longer carry a tag that says nothing

- `:::concept dist "Redo only"` drew the word "DIST" above the name. `dist`, `micro`, `rust` and `perf` only pick a colour, so the renderer now puts that colour on the card's name and leaves the word out. 197 cards in the sample articles change; no article text does. This differs from the Kit board, which draws the word.
- Any other word is still shown as a tag ("DEFAULT", "WRITERS" in the Postgres MVCC article), and a card without a word no longer draws an empty pill.
- The directive guide the editor and the assistant read says which words are colours. `RENDERER_VERSION` 36, so stored articles are drawn again.
- Site health: the "Couldn't save" note after a refused Ignore keeps its distance from the row below it. The check that presses every control found it touching.
