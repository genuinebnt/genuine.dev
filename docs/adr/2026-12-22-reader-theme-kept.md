# A reader's theme picks are kept in the browser

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the session storage half of ADR-063

## Context
ADR-063 kept a reader's family, mode and accent in `sessionStorage`, so closing the tab (or iOS dropping it) lost them.
The owner asked for the theme setting to persist, and for light and dark to be automatic.

## Decision
The picks are one `localStorage` value, `themePrefs` (`family`, `mode`, `accent`, `tones`), read by `resolveTheme` and by the
boot script before first paint. A missing `mode` is System: the device decides, live. A kept family the owner no longer
offers falls back to the default. Saving a new default family drops this browser's family pick. A pick made in one tab
shows in the others. The sun/moon button and `T` drop the mode pick when the result matches the device, so one extra tap
does not pin a reader to light or dark for good.

## Why
Every other reader preference (motion, comfort, reading) already lives in `localStorage`. Rejected: saving picks to the
account (only the owner signs in, and a phone and a desktop can reasonably differ) and switching by time of day (the
device's own schedule already does that).
