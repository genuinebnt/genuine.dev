# One font for every page

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none (extends 166, whose four fonts it takes over)

## Context
Three settings changed the font. The owner's "Reading font" changed every page although its name said articles. Aa in an article changed
the prose and nothing else. "Readable font" under Comfort changed the whole site, to the font that Aa calls Clear. The owner looked for a
way to change the font of the site on a phone, found none, and asked for what articles have, on every page.

## Decision
- `ReadingPrefs.fontFamily` (Sans, Serif, Mono, Clear) is the font of every page. Aa in an article and Appearance (on a phone the "You"
  sheet) set the same choice; the phone's two sheets and the desktop popover draw it with one component (`FontChoice`).
- The stylesheet does it in one place, `_site-font.scss`: `data-font-family` on `<html>` sets `--sans`, which all text but labels, numbers
  and code already uses. The owner's font is written as `--site-sans`, which is what Sans means.
- "Readable font" is gone. The boot script moves a browser that had it on to Clear, once.
- The owner's setting is called Site font, and is for visitors who have not picked one.

## Why
- **A longer list for readers** (the owner's seven fonts) would be a second font list beside Aa's, and most of those come from Google.
- **Keeping the article's font apart from the site's** would need two settings with the same four names, and a page in two fonts.
- **A second attribute with `!important`**, as Readable font had, is not needed once the owner's font has a name of its own.
