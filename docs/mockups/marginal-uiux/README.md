# Marginal UI/UX pass — source mockups

The design references for the 2026-08-10 chrome rework. Unlike
`docs/mockups/ui-ux-mockup.html` (kept as a historical snapshot and deliberately
not updated), **these are current** — the shipped UI is meant to match them, so
they're the thing to check a change against.

Each is standalone HTML: open in a browser, no build step. They hard-code a dark
palette; the real implementation resolves the same roles through the site's theme
tokens (`--bg`, `--surface`, `--border`, `--text`, `--muted`, `--faint`, `--acc`),
so every theme family gets the same layout.

| File | Covers | Shipped in |
|---|---|---|
| `navbar.html` | The flat navbar: one control family, clock, theme/accent picker, search, admin CTA | ADR-034 |
| `articles-list-grid.html` | Index pages: wide search, filter chips, meta row, grid cards, list rows, the searching state with its link-graph sidebar, the landing page's selected-projects container, the about page, and the admin panel (including opt-in multiselect) | ADR-035, 037, 038, 039 |

## Reading them

The `.section-label` above each block states what the block is arguing for —
e.g. *"stat squares cut, search made the header's main act"*, *"one container,
hairline rows, accent colors cut"*. That line is the intent; the CSS underneath
is the specification (spacing, sizes, radii, borders).

## Known deviations in the implementation

Deliberate, and worth knowing before "fixing" one:

- **Line clamps on grid cards.** The mockup lets titles and summaries run to
  their natural length. Real content is far less uniform than mockup copy, so
  `.fc-title` / `.fc-summary` clamp at 3 lines — without it, one long summary
  makes its whole grid row tall and the column ragged.
- **Grid columns.** The mockup is a fixed 3-up. The implementation is
  `auto-fit` capped at 3, so it degrades to 2 and 1 on narrower viewports
  instead of overflowing.
- **The list is a real `<table>`,** not a CSS grid, so it keeps its semantics
  for screen readers and its sortable-column headers. Column widths match the
  mockup's `1fr / 140px / 100px / 70px`.
