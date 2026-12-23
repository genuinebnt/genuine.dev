## One copy of every shared style and helper

The owner asked for a review of the CSS and the React code with repeats grouped. Pages look the same as before except where noted.

- **Styles.** Animations live once in `_motion.scss` (28 files had their own), text for screen readers is `.k-spoken` or
  `@include spoken-only` (13 copies), and the page frame, panels, figure lists, filter rows and tables have one set of classes
  (`ly-*` for the frame and panels, `k-*` for the parts) where Analytics, Settings and Reading each had one. Start a post uses the
  assistant's cards, chips and buttons (`ab-*`). Pieces two components share are mixins in `_tokens.scss`. Old styles nothing used are gone.
- **Visible on purpose:** Analytics takes its column widths from Settings → Layout like the other pages, so its side columns are wider.
- **Settings pages** share `useSettingsForm`: loading, the draft, counting changes, saving, and following a change the
  assistant makes. A save that fails now says why on every page; several said only that it failed.
- **Copy buttons** share `useCopied`, `copyText` and `copyWithToast` (`lib/copyCheck.ts`). About ten of them did nothing at all when the
  browser refused; every one now says so.
- **Values kept outside React** share `createListeners` (27 stores), the AI log and the speed log share `LogPanel`, and
  `plural`, `twoDigits`, `DAY_MS` and `storedRecord` exist once.
- **Fixed:** two animations were both named `ag-ring`, so the ring around the working assistant's avatar played the header button's.
- **Checks:** Stylelint `genuine/no-copied-block` fails a rule of seven or more declarations drawn a second time and an animation
  written twice; ESLint fails a direct `clipboard.writeText` and a hand-made set of listeners.
