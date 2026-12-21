## Ring and other compact covers fill the card instead of sitting in a strip

- Round or compact drawings (ring buffer, ring passing, consistent hashing, clock replacement, stacks, small graphs; about 30) are now drawn on the narrow canvas even in a wide card, so rings stay round and are centred in the whole frame; before, the wide canvas stretched them flat into the lower part of the card (`isCompact` in `components/cover/fit.ts`, `data-compact` in `_cover-art.scss`).
- `fit.mjs` clamps measured extents to the canvas, so rays and ripples that run off it on purpose no longer stretch a cover's crop.
- `metrics.mjs` also reports where the art sits in the frame (the card's top strip puts the middle of most art at 60% of the height).
