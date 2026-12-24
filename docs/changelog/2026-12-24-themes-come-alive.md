## Themes come alive
- Every festival and world has a dawn and a dusk: its sky warms by the reader's own clock, and its lamps come on one by one. Home's scene is drawn again every ten minutes while that lasts, and not at all otherwise.
- Every one has a small story on Home that goes on each day (festivals) or each week (worlds), and one hidden thing that answers a press and has changed by the next day. What was found is kept in the reader's browser for three weeks.
- The browser's tab wears the theme's icon, and the site's mark has it as a small pin wherever it leads Home: the header, the phone's tab bar, the footer and the sign-in page.
- `Costume` is the one list of what a theme has: every part is required or left out with a reason, `lib/festival/themes.test.ts` checks that each really draws, and docs/THEMES.md is written from it. New themes can no longer miss a part (ADR 2026-12-24-one-list-of-every-theme-part).
- Settings → Festivals says what every theme does in every place, and shows its own icon; the pictures drawn a second time for the settings are gone.
- Theme names are in `lib/outfits.ts` alone; the layout check and the picture script no longer keep lists of their own.
