# Cover contact sheet

Reviews every cover animation at once, without running the full stack. Run from `frontend/`
(needs `npm ci` and Playwright's Chromium; set `CHROMIUM_PATH` to a browser binary if Playwright's own isn't installed).

```
node cover-sheet/render.mjs --out cover-sheet/out            # sheet.html + one PNG per family and frame
node cover-sheet/render.mjs --theme light --frames 2,5,8     # other theme / moments in the cycle (seconds)
node cover-sheet/render.mjs --only sys-shader,tip-git-branch --width 480 --cols 2   # large hero size
node cover-sheet/analyze.mjs --out cover-sheet/out           # JSON: static covers, shapes spilling past the frame
node cover-sheet/perf.mjs --out cover-sheet/out              # JSON: frame rate with 12 copies of each cover on a page
```

```
node cover-sheet/strips.mjs --out cover-sheet/out --rows 14      # a filmstrip per cover (the same drawing at five moments of its cycle): the quickest way to see motion problems
node cover-sheet/metrics.mjs > metrics.json                       # JSON per cover: share of the cycle nearly empty, how much of the frame the art uses
npm run covers:fit                                                # re-measure where each cover draws and rewrite motifs/fit.generated.ts (run after adding or changing a drawing)
```

```
npm run covers:cards -- --width 393 --height 150 --dpr 2 --theme dark   # every cover inside the real card frame; exit 1 on a problem
```
`cards.mjs` is the regression check (the card frame is the real one: topic badge and caption plate; the old read chip moved to the footer): it fails on a drawing cropped by the frame, shapes under the badge, read chip or caption, a near-empty frame, or a cover that is not a plain SVG vector (blurry on 2x/3x). Run it at 393, 330 (phone) and light too; it writes PNG sheets to `cover-sheet/out` for a visual pass.

`node cover-sheet/pages.mjs [outDir] [baseUrl]` runs the same checks on the real Home Latest and Library grid pages (backend with seed data + `npm run dev`); give a few posts a catalogue cover first, since sample posts use their topic animation.

Open `cover-sheet/out/sheet.html` in a browser to watch the whole catalogue play live. Covers are
seeded, so `--seed n` shows another arrangement.

Notes when reading the results:
- Scripted covers (sorts, graphs, CRDTs, compilers) run 7–14 s and fade out at the end of a cycle, so one frame can be blank. Compare several frames before calling a cover broken.
- `analyze` flags intentional overshoots too (scanner sweeps, ray lines, ripples); only investigate a cover whose own drawing sits outside the frame.
- `perf` runs in software-rendered headless Chromium: compare covers to each other, not to a phone. Last run, all 349 stayed near the 60 fps cap (the 112 added later: 54–61, slowest `conc-cancellation`) except the dynamic-programming tables (`alg-knapsack` ~33, `alg-lcs` ~39), whose per-cell reveals are the remaining heavy ones.
- Retired ids live in `RETIRED_MOTIFS` (`lib/cover/library.ts`) and resolve to their replacement, so pinned covers never break.

## Framing (`components/cover/fit.ts`)

Drawings are authored on a 240×126 (wide: 360×126) canvas and mostly sit in a band of it. `DrawnCover` crops the `viewBox` to each motif's measured extent (all seeds, whole cycle: `motifs/fit.generated.ts`) plus a margin, at most 2.2× closer than the whole canvas, so the art is centred and fills the card. `cover.test.ts` fails when a catalogue id has no measurement: run `npm run covers:fit`.
