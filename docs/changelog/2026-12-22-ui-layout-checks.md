## Checks that catch layout bugs before a person does
- `docs/UI-GUIDELINES.md`: the UI rules, one per kind of bug reported from screenshots, and what checks each.
- Stylelint in `npm run lint`: one selector is styled by one file, a class styled page-wide in one file is not reused by another, grid tracks can shrink, no `vh`.
- `npm run layout`: opens every page and the main panels at 1440, 1024 and 390px and fails on overlap, spills, cut-off panels, wrapping button rows, a misplaced highlight or crammed text. Known findings are listed, so only new ones fail.
- `just check-ui` runs every UI check locally, without CI.
- The analytics chart's tooltip stays inside its card; on a phone it hung off the screen and made the page scroll sideways.
