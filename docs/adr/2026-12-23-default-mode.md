# The owner picks the mode the site opens in

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the rejected default mode in ADR 2026-12-23-default-looks-light-and-dark, and "a missing `mode` is System" in
  ADR 2026-12-22-reader-theme-kept

## Context
A visitor who picked nothing always got their device's light or dark. The owner asked to choose which one the site opens in.

## Decision
`site_theme.default_mode` is `system` (the default, as before), `light` or `dark`. A reader's missing `mode` now means the
owner's default, so `system` is a pick of its own and is kept when the default is something else. Picking the default mode,
or landing on what it gives with the sun/moon button or `T`, drops the pick and follows the default again.

## Why
Readers who picked light or dark before keep it. The field is not called `mode`: themes stored before ADR-056 carry a `mode`
from a setting that was retired, and reading it would switch the site without the owner asking.
