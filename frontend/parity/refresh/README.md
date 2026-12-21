# Diff checkers for the refresh build

Two checkers hold the build to the refresh boards (`docs/redesign/REFRESH.md`: "nothing deviates"). Run both on every tile you build and
attach the images to the PR.

## 1. Tile parity: does the app draw the board's tile exactly?

```
npm run parity:tiles -- --only M278            # needs the app and API running (same setup as `npm run parity`)
npm run parity:tiles:selftest                  # no server: proves the checker catches known differences
```

Add a spec for each tile in [`specs.mjs`](specs.mjs) in the same change that builds it (the fields are documented there). It finds the tile on
the board by its plan item (`M278`), finds your component in the app by a stable `data-` attribute, and compares:

- **pixels**: both element screenshots; the report folder gets `M278-dark.png` with board, app and a diff side by side;
- **boxes**: every visible item (text, control, image, icon) paired by what it says and what it is, each box relative to the tile, within 1.5 px;
- **style**: font, size, weight, line height, letter spacing, colour, background, border, radius, padding, shadow;
- **copy and structure**: text that differs, items the app lacks, items the board lacks.

Any difference fails the run. Output: `frontend/parity/tiles-out/report.md` and `report.json`. Use `text: "ignore"` only for a tile that shows live data, and say why.

## 2. Layout review: what a screenshot shows and a style diff misses

```
npm run review -- --target app --only Library --sizes 1440,820,390
npm run review:selftest
```

`parity/review` runs deterministic detectors over any route at three widths in both themes. The refresh build added four:

| Detector | Finds |
|---|---|
| `overlap` | two readable or pressable things on top of each other; an error in normal flow, a warning when one is a positioned layer |
| `hit-area-overlap` | on touch, two small controls whose 44 px tap areas share pixels |
| `tight-padding` | text within 4 px of the edge of its own border or background |
| `misaligned` | blocks stacked in one column whose left edges differ by 1 to 3 px |
| `loose-gap` | in a stack of three or more rows, one gap over 40 px and over four times the usual gap |
| `empty-band` | a box 120 px or taller with a border or fill whose content ends far above its bottom edge (over 48 px and 40% of its height) |

The existing ones (sideways scroll, clipped text, tap targets, contrast, missing labels) still run. Every finding comes with an annotated crop in
`frontend/parity/review-out/`. Fix each error; explain each warning in the PR or fix it.
