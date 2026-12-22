# One health list

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the part of ADR 184 that kept a separate content-health report for Author tools

## Context
Site health and Author tools each listed problems, with overlapping checks, two endpoints and two sets of words. The
owner had to look in both, and ignoring a finding was only possible in one.

## Decision
`GET /api/admin/site-health` is the only health read. `domain::site_health` gains three checks (links that did not
answer, old crate versions, pages missing from search) and each finding carries `details`: the address and its answer,
or the version and the newest one. The restore drill's status travels beside the findings as `backups`, because it is
about the site and not a page, and must not be ignorable. Author tools, the Library panel and the pinned "Broken links"
card count from this board.

## Why
Every check is about a page, so one ignore rule (check and slug) covers all of them, and one count cannot disagree with
another. Crate versions are therefore listed by page and not by crate. Rejected: keeping the report endpoint for the
smaller readers, which would leave two definitions of a dead link.
