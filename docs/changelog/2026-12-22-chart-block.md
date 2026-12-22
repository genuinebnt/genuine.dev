## A chart block

- `:::chart "p99 latency" ms lower` draws grouped bars from a table of numbers: columns where there is room, bars across on a phone, a legend, "Show the numbers", and a figure number like a diagram's. The assistant adds it with `docs.insert_block`; numbers it cannot read are refused instead of drawn.
- `:::section`'s label can now be given to `docs.insert_block` too, so every block a post can hold can be written from data (a test holds this for each new one).
