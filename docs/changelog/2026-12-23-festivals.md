## The site dresses up for Christmas and New Year
- Christmas (1 to 26 December): a snowy valley with lit trees, a far train and a sleigh at Home's top right; snow on cards, buttons, numerals and the header, which slides off when a card is pointed at; a wreath round the progress ring; small firs along the footer. Light mode is the same place by day.
- New Year (27 December to 3 January): a harbour at five to twelve with fireworks, confetti on the cards, a clock round the progress ring and lit houses along the footer.
- Settings, Festivals: each festival's switch and dates, the year ahead as a bar, pictures of how it looks, and "See it on the site", which shows it only in that tab. An animation switch keeps the look and stops what moves.
- Readers have "Festival animation" in the Appearance panel under Motion while a festival is on. Reduce motion stops it too.
- `GET /api/festivals` and `PUT /api/admin/festivals`; the settings history and the reset cover them. No migration.
- The page checks look at the site as it is on a plain day, and at each festival as a screen of its own.
- `node scripts/festival-pictures.mjs` in `frontend/` retakes the pictures the settings page shows. Board: `docs/redesign/Refresh57-Festivals.html`, decision: ADR 2026-12-23-festival-drawings.
