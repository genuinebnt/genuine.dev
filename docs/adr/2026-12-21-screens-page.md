# The Screens page keeps the screenshot reviewer's findings; it does not run the reviewer

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Board A10 draws Library → Screens: findings of the screenshot reviewer with evidence, filters, "new since the last run", "Prepare a fix" and "Not a bug". The reviewer already exists (`npm run review`, plan §55): deterministic detectors, a findings report grouped by root cause, no model. It had nowhere to be read between runs.

## Decision
- `npm run review -- --upload` posts the report's groups and the list of cells it looked at (`screen · theme · width`) to `POST /admin/screens/report`. `screen_findings` holds one row per root cause (its key is the report's `cause`), `screen_runs` one row per upload.
- `agent_pack::screens::reconcile` decides what a run does to each stored finding: seen again, back after being fixed, or fixed. A finding is fixed only when the run looked at every cell it was last seen on, so a run of two screens never "fixes" the rest. A finding the owner marked "not a bug" stays marked when seen again.
- `GET /admin/screens` and `POST /admin/screens/dismiss` serve the page. "Prepare a fix" writes a `screen` change brief (board from the screen name, evidence as the contract, the detector as the test) into the Extend form's draft; the owner checks it there. A missing-alt finding is a content problem and gets no brief.
- Nothing on the server launches a browser. The page says how to run the reviewer and that it is not scheduled.

## Why
The reviewer needs a browser and a running site, which the API process does not have; storing its report costs one table and keeps the page honest about what ran when. Grouping by cause (already the report's shape) gives the board's "one row per problem". Rejected: running the reviewer from a button (would put a headless browser in the API's reach), and storing every finding and screenshot (a wall of repeats, and crops are large).
