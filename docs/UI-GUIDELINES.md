# UI guidelines, and the checks that hold them

Read this before changing anything a person can see. Run **`just check-ui`** (or `scripts/check-ui.sh`) before
merging: it needs no CI, takes about fifteen minutes (the click-through check is most of it), and in a sandbox it starts and stops the site itself.

## The rules

Each rule comes from a bug a person reported from a screenshot.

| Rule | How to hold it | Checked by |
|---|---|---|
| Nothing is drawn outside its card, control or screen. | Grid tracks are `minmax(0, 1fr)`, flex children that hold text get `min-width: 0`, a bar's scale includes its largest value. | layout `spills-box`, `horizontal-overflow`, `outside-viewport`; Stylelint `genuine/grid-track-can-shrink` |
| Nothing is cut off. A panel fits the window or scrolls to its end. | A side panel's height is the space below the header, not the window. Use `dvh`, never `vh`. | layout `cut-off`, `clipped-text`; Stylelint `unit-disallowed-list` |
| Things do not draw over each other. | Content in the middle column never reaches into a sticky rail's column; wide things scroll or open larger. | layout `overlap`, `sticky-collision` |
| A row of actions is one row on a wide screen, and a button's label is one line. | If they cannot all fit, group them into rows on purpose or move some into a menu. Suggestions, whose number and length come from the data, may fill several lines: mark their box `data-cloud`. A button that is a sentence someone wrote is marked `data-sentence`. | layout `wrapped-row` |
| The highlight sits exactly on the selected option. | Use `.k-seg`. Its pill assumes equal columns, so never let one segment grow wider than the others. | layout `highlight-mismatch` |
| A layout breakpoint actually fires. | In `@container`, write a Sass variable as `#{$name}`; bare, it is left as text and the query never matches. | Stylelint `genuine/container-query-variables` |
| Text has room: at least 6px from a control it does not belong to. | Space label, field, help and caption with `gap`, not with line height. | layout `crammed` |
| What is being edited has one thin line, and no glow. | A field in use colours its own 1px border. A selected block has one 1px line 4px away from it. A word typed on a card is tinted and has no line. Buttons and links keep their 2px keyboard ring. | **By eye.** |
| One component owns a class. | Before naming a class, search `frontend/styles` for it. Prefix it with the component's own name, and scope its rules under the component. A part meant for reuse belongs in a kit file (`kits` in `stylelint.config.mjs`); a class that others restyle on purpose is in its `adjusted` list. | Stylelint `genuine/one-file-per-selector`, `genuine/page-wide-class` |
| One look is written once. | Before writing a card, a head, a field or an animation, look for it in the kit files, the mixins of `_tokens.scss` and the keyframes of `_motion.scss`. A part used in markup is a class; lines two components share are a mixin. A copy button uses `useCopied`, a settings page `useSettingsForm`, a store `createListeners`, a count with its word `plural`. | Stylelint `genuine/no-copied-block`; ESLint `genuine/no-copied-function`, `genuine/use-plural`, `no-restricted-syntax` |
| What lies over the page goes away on a press beside it, and on Escape. | A dialog lies on a `Scrim`, a phone panel is a `Sheet`, a menu hung off a button uses `useFloatingMenu` (`Popover` in the editor), anything else `useDismiss`. Never listen for `mousedown`: an iPhone sends none for a tap on plain page. What is meant to stay (the assistant, a side panel, words half typed) says so with `data-stays-open`. | `layout:hidden` presses beside every popup; ESLint `no-restricted-syntax` |
| What is drawn for light and for dark is right from the first paint. | The server does not know a reader's mode, so a drawing chosen in JavaScript shows dark first. Draw both and let the classes `when-light` and `when-dark` choose; a picture is a `ModePicture`. `useLightMode` is for words only. | layout (a light page that asks for a `…-dark` picture fails) |
| What floats beside something stays beside it while the page scrolls. | A card or menu beside words, a link or a box uses `useBeside`, which makes it a part of the page; one hung off a button uses `useFloatingMenu` (`Popover` in the editor). Never keep a `getBoundingClientRect` from when it opened: it is a place on the screen, not on the page. | `layout:hidden` scrolls under every popup (`left behind by a scroll`) |
| A small menu looks like every other one. | Draw its rows with `MenuRow` (`MenuFace` inside a link), split groups with `MenuDivider`, put what deletes last with `bad`. Its box is `.k-menu` or the editor's `Popover`, and any other small box over the page takes `@include menu-shell`; its keys are `dropdownKey`, or `useMenuFocus` where a pointer must not take the selection. An icon is `LineIcon` or `CloseIcon`, never a typed "×", "▾", "+" or "↑" (ESLint `genuine/drawn-icons`). A block is marked with `BlockIcon` or `blockMark`; a new one needs its drawing in `BLOCK_ICONS`. A list that takes another's place starts with the way back to it. | **By eye.** |
| Keys are declared with the Mac's signs ("⌘⇧P") and shown as the reader's keyboard names them ("Ctrl+Shift+P"). | A hint is a `KeyHint`, a sentence with keys in it a `KeyWords`; `data-tip`, `MenuRow keys` and a notice's `detail` do it by themselves. Outside React: `writtenKeys` (`lib/keyNames.ts`). | `lib/keyNames.test.ts` |
| A title can be one long word. | `body` breaks it. A grid that holds titles says `grid-template-columns: minmax(0, 1fr)`: without columns it grows as wide as the word. | Layout screens `long-titles-*` |
| A page about a list never shows it as empty because the server did not answer. | On a public page read it with the function that throws (`getPostsOrThrow`, `fetchTilsOrThrow`): `app/error.tsx` says the site is away and comes back by itself. The one that answers `[]` is for a list beside what the page is about. | |
| Something that went wrong looks the same wherever it happens, and never like "nothing here". | Under a field, a list or a card: `ErrorNote`. In the place of a list or a screen that did not load: `LoadError`, with Try again (`SettingsList` takes `failed`). A turn of the assistant: `Notice`, in the chat and in ⌘K alike. A change that was put back: `RefusedNote`. So a fetch for the owner's screens throws rather than answering with an empty list, and a settings panel reads through `useSettingsRead` (`fetchX.stored`, never `fetchX()`), or Save would write built-in values over the real ones. A field that is empty or half typed is said by `InvalidField` for every form: write `required` or `type="email"` and nothing else. A step that is done, failed or running is marked by `StepMark`. | ESLint `genuine/one-error-line`, `genuine/drawn-icons`; `lib/invalidField.test.ts` |
| What is still on its way looks like it, and nothing is stated before it is known. | In place of a list or a panel's figures: `RowsWaiting`; of a whole page under its real head: `ColumnsWaiting`; of settings panels: `SettingsFrame` by itself for what `useSettingsRead` reads, and its `waiting` for the rest. Never a bare "Loading…" or an empty page, and never "0", "Off" or "Nothing yet" for a value that is still `null`: a count is "–" until it is read. A button that is working says so in its own words ("Saving…"). A picture that cannot be loaded needs nothing: `lib/unreadPictures.ts` marks it wherever it stands. | Layout screens `waiting-*` and `pictures-unread`; `lib/unreadPictures.test.ts` |
| The assistant at work looks the same in every place that asks it. | `RunLine` draws it (the words, the clock, the steps); `WaitingLines` stands where the answer will be. | **By eye.** |
| Labels, cards and columns line up. | Use the kit's parts and the same gap for siblings. | **By eye.** `npm run review` lists near-misses (`misaligned`, `loose-gap`, `empty-band`) but does not block. |

Rules that already had their own checks:

- New style lines use logical properties (`scripts/check-logical-css.py`) and motion tokens (`scripts/check-motion-durations.py`).
- What a press shows or hides moves by itself (`lib/pressMotion.ts`). A part shown by a class needs `@include appears`; one with motion of its own gets `data-own-motion`. `npm run motion:hidden -- --only <page>` lists what still jumps; the whole table is in [redesign/MOTION.md](redesign/MOTION.md).
- An endless loop moves only `transform` and `opacity` (the `dot-*`, `waiting` and `colour-line` mixins in `_tokens.scss`), and what follows
  the scroll goes through `followPage` (`lib/pageFrame.ts`). `npm run perf:audit` names what does not (ADR 2026-12-23-loops-on-the-graphics-card).
- What follows the pointer is moved with `transform` and measured before the drag, not in each frame (`BlockMarquee.tsx`). A rule with `:last-child`
  or `:has()` names what it styles at the end, never `*`, or the whole page is restyled (`lib/stylesheet.test.ts`).
- A style that only pages under `/admin` need goes in a partial of `styles/owner.scss`, everything else in one of `globals.scss`, so readers
  do not download the editor's (`lib/ownerStyles.test.ts`).
- A scroll region has `overscroll-behavior: contain` (`lib/scrollChaining.test.ts`).
- Nothing from the old design comes back (`npm run parity:legacy`).
- No sentence names a model or the company that makes it, because models change. Say "the model", or show the name the settings
  hold (`settings.model`). Only the provider pickers in Settings → AI name companies.
- Phones: nothing gets smaller, narrower or distorted; text stays readable in place; touch targets are 44px.

## Two layout checks

Most layout bugs hide in what is closed when a page loads, so there are two checks with the same detectors:

- **`npm run layout`** (`parity/review/gate.mjs`) opens every page, and the panels listed with steps in
  `layout-screens.mjs`, at 1440, 1024 and 390px.
- **`npm run layout:hidden`** (`parity/review/explore.mjs`) needs no list. It presses every control of every page
  (tabs, folds, menus, dialogs, and the controls that those bring up) at 1440 and 390px and judges each state.
  Nothing it presses changes data: a request that writes is answered with an error, so failure states show too, and
  one that asks the model gets a made-up answer from `parity/review/answers.mjs`, so the result cards show. While
  working on one page: `npm run layout:hidden -- --only editor --live`; `--shots DIR` keeps a picture of every state,
  worth a look by eye. It prints the presses that lead to a finding.
- **`npm run layout:safari`** (`parity/review/safari.mjs`) opens the public pages and every article at 390px in Chromium and in
  WebKit, Safari's engine, and fails when a page does not open there or a drawing lacks a part (an arrowhead is enough). CI runs it
  and keeps both pictures of each drawing that differs. It is the engine and not an iPhone: the address bar, gestures and iOS are not in it.

It exists because the editor's "More like this" list was broken for a day in plain sight of the first check: the fold
starts closed and nobody had listed it.

## What to do with a finding

- The layout check prints the screen, width, element and measurement, and saves a picture with the problem boxed in
  `frontend/parity/layout-out/` (`hidden-out/` for the click-through check). Fix it.
- `frontend/parity/review/known-layout.txt` holds findings that predate the check. When you fix one, delete its line
  (`npm run layout -- --update` rewrites the file). Never add a line to get past the check without saying why in the
  pull request.
- Two components with one class name: rename one of them. `adjusted` in `stylelint.config.mjs` names the kit classes
  that other stylesheets restyle on purpose. It is a list of names, not a count, because a count hides a new clash among
  the old ones.
- Stylelint's other known findings are in `frontend/stylelint-suppressions.json`, a count per file and rule. Lower the count (or
  delete the entry) when you fix one.
- If a detector is wrong, fix the detector and add the case to `parity/review/fixtures/`, so
  `npm run review:selftest` keeps it fixed.

## When you add a page or a panel

Add a row to `frontend/parity/review/layout-screens.mjs`. A page with no row fails `lib/layoutScreens.test.ts`. What
a press opens is found by the click-through check; what no press opens (typing, selecting, a right-click) needs a row
with an `open` step and `explore: true`. A new full page belongs in `beside` too. A new card that shows what the model
answered needs an answer in `parity/review/answers.mjs`.

## What the checks cannot see

Look at these yourself, in a browser:

- Content that needs live data or a model key (search timings, embeddings, the assistant's running conversations).
- Hover states, drag states and motion in progress.
- Dark theme, Safari and Firefox. The check runs Chromium in the light theme.
- Widths other than 1440, 1024 and 390px, plus the assistant docked at 1512px (340px column) and 1280px (560px
  column) on the pages listed with `beside` in `layout-screens.mjs`.
- Whether it matches the board in `docs/redesign`, and whether it is big enough to read comfortably.

## Libraries

- **Stylelint** (with `stylelint-config-recommended-scss` and five rules of our own in `frontend/lint/`) reads the
  stylesheets. It cannot know how a page renders, which is why most rules above are checked in a browser.
- **Playwright** renders the pages; the detectors are ours (`parity/review/detectors.mjs`). The ready-made layout
  inspector packages found on 2026-12-22 were too young to depend on.
- **axe-core** already checks accessibility in the smoke test.
