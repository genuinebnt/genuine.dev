# UI guidelines, and the checks that hold them

Read this before changing anything a person can see. Run **`just check-ui`** (or `scripts/check-ui.sh`) before
merging: it needs no CI, takes about five minutes, and in a sandbox it starts and stops the site itself.

## The rules

Each rule comes from a bug a person reported from a screenshot.

| Rule | How to hold it | Checked by |
|---|---|---|
| Nothing is drawn outside its card, control or screen. | Grid tracks are `minmax(0, 1fr)`, flex children that hold text get `min-width: 0`, a bar's scale includes its largest value. | layout `spills-box`, `horizontal-overflow`, `outside-viewport`; Stylelint `genuine/grid-track-can-shrink` |
| Nothing is cut off. A panel fits the window or scrolls to its end. | A side panel's height is the space below the header, not the window. Use `dvh`, never `vh`. | layout `cut-off`, `clipped-text`; Stylelint `unit-disallowed-list` |
| Things do not draw over each other. | Content in the middle column never reaches into a sticky rail's column; wide things scroll or open larger. | layout `overlap`, `sticky-collision` |
| A row of actions is one row on a wide screen, and a button's label is one line. | If they cannot all fit, group them into rows on purpose or move some into a menu. | layout `wrapped-row` |
| The highlight sits exactly on the selected option. | Use `.k-seg`. Its pill assumes equal columns, so never let one segment grow wider than the others. | layout `highlight-mismatch` |
| A layout breakpoint actually fires. | In `@container`, write a Sass variable as `#{$name}`; bare, it is left as text and the query never matches. | Stylelint `genuine/container-query-variables` |
| Text has room: at least 6px from a control it does not belong to. | Space label, field, help and caption with `gap`, not with line height. | layout `crammed` |
| One component owns a class. | Before naming a class, search `frontend/styles` for it. Prefix it with the component's own name, and scope its rules under the component. A part meant for reuse belongs in a kit file (`shared` in `stylelint.config.mjs`). | Stylelint `genuine/one-file-per-selector`, `genuine/page-wide-class` |
| Labels, cards and columns line up. | Use the kit's parts and the same gap for siblings. | **By eye.** `npm run review` lists near-misses (`misaligned`, `loose-gap`, `empty-band`) but does not block. |

Rules that already had their own checks:

- New style lines use logical properties (`scripts/check-logical-css.py`) and motion tokens (`scripts/check-motion-durations.py`).
- A scroll region has `overscroll-behavior: contain` (`lib/scrollChaining.test.ts`).
- Nothing from the old design comes back (`npm run parity:legacy`).
- Phones: nothing gets smaller, narrower or distorted; text stays readable in place; touch targets are 44px.

## What to do with a finding

- The layout check prints the screen, width, element and measurement, and saves a picture with the problem boxed in
  `frontend/parity/layout-out/`. Fix it.
- `frontend/parity/review/known-layout.txt` holds findings that predate the check. When you fix one, delete its line
  (`npm run layout -- --update` rewrites the file). Never add a line to get past the check without saying why in the
  pull request.
- Stylelint's equivalent is `frontend/stylelint-suppressions.json`, a count per file and rule. Lower the count (or
  delete the entry) when you fix one.
- If a detector is wrong, fix the detector and add the case to `parity/review/fixtures/`, so
  `npm run review:selftest` keeps it fixed.

## When you add a page or a panel

Add a row to `frontend/parity/review/layout-screens.mjs`. A page with no row fails `lib/layoutScreens.test.ts`. A
popover, dialog or drawer needs its own row with an `open` step, and a new full page belongs in `beside` too: most layout bugs hide in things that are closed when
the page loads.

## What the checks cannot see

Look at these yourself, in a browser:

- Content that needs live data or a model key (AI answers, search timings, embeddings).
- Hover states, drag states and motion in progress.
- Dark theme, Safari and Firefox. The check runs Chromium in the light theme.
- Widths other than 1440, 1024 and 390px, plus the assistant docked at 1512px (340px column) and 1280px (560px
  column) on the pages listed with `beside` in `layout-screens.mjs`.
- Whether it matches the board in `docs/redesign`, and whether it is big enough to read comfortably.

## Libraries

- **Stylelint** (with `stylelint-config-recommended-scss` and four rules of our own in `frontend/lint/`) reads the
  stylesheets. It cannot know how a page renders, which is why most rules above are checked in a browser.
- **Playwright** renders the pages; the detectors are ours (`parity/review/detectors.mjs`). The ready-made layout
  inspector packages found on 2026-12-22 were too young to depend on.
- **axe-core** already checks accessibility in the smoke test.
