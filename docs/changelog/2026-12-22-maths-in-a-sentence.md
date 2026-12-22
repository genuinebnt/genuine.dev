## Maths in a sentence

- The editor draws `$…$` and `$$…$$` in a sentence as the page does. It is saved as the text it was typed as, and the renderer itself says which dollars make a formula (`formulas` in the WASM module), so the two cannot disagree.
- A press on a formula, or Enter on a selected one, opens its box: the TeX, how it will look and what is wrong with it. The arrows and Backspace treat a drawn formula as one thing.
- "Own line" in that box moves the formula out of its sentence into an equation block, and "Turn into, Paragraph" on an equation moves it back.
- The grammar check no longer reads TeX as English, and smart quotes leave the primes in a formula straight.
