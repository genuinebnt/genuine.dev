## Sliders a reader can move

- `:::explore "Quorum overlap"` gives a post up to six sliders and what follows from them: a row of dots that fill and ring, computed numbers and a verdict. The server draws it at its starting values, so it reads without scripts, and the sliders work by drag, tap and keyboard. The assistant adds it with `docs.insert_block`.
- No code from a post runs in a reader's browser: the server parses each formula (numbers, slider names and a short list of operations) and the page only walks the parsed tree, with a shared list of cases holding both sides to the same answers.
