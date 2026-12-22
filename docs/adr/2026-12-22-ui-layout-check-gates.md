# A layout check gates pull requests; the board comparison does not

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Overlaps, spills, cut-off panels and crammed text kept reaching the owner. The board comparison (`npm run parity`)
is report-only and fails on every pull request, so a new mismatch goes unnoticed, and no existing check looked at
how a page lays out. GitHub CI may be switched off.

## Decision
`parity/review/gate.mjs` renders every screen in `layout-screens.mjs` and fails on a finding that is not in
`known-layout.txt`. It reuses the review agent's detectors, runs as its own CI job on pull requests and locally
through `just check-ui`. Stylelint holds the causes that can be read from the stylesheets, with a suppressions file
for what predates the rules.

## Why
- The detectors judge the page against itself (does it overlap, spill, clip), so a redesign does not invalidate a
  baseline the way a board or screenshot comparison does.
- Rejected: screenshot diffs as the gate (every intended change needs new images), and third-party layout inspector
  packages (no releases or users yet on 2026-12-22).
