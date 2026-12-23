# The owner's default look is set apart for light and for dark

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the "one default family" half of ADR-056

## Context
The site had one default family and no default accent; light or dark only picked that family's variant. The owner asked for
"default settings for light and dark mode".

## Decision
`site_theme` holds `dark_theme`, `dark_accent`, `light_theme` and `light_accent`. An accent is a named one, a hex colour, or
null for the theme's own. `resolveTheme` and the boot script settle the mode first (the reader's, else the device's), then the
family (the reader's, else the default of that mode), then the accent (the reader's, else the one set for that default).

- A reader who picks another family gets that family's own accent: the owner chose theirs for the default it sits on.
- A reader's family pick covers both modes. Picking the default of the mode on show goes back to following the defaults.
- On an article the topic's colour outranks the owner's accent (`html[data-accent-default]`), while a reader's own named
  accent still outranks the topic.
- A value saved with one `theme` (the database, the settings history, a backup) reads as that family in both modes. Nothing
  is rewritten until the owner saves.

## Why
Four flat fields rather than two nested objects: the settings history, the assistant's journal and the "changed" count all
compare a setting field by field, so each says "light theme: nord → marginal". Rejected: a default mode for visitors; System
already follows the device, and the owner asked for that on 2026-12-22.
