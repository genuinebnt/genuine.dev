## Library → Screens: the screenshot reviewer's findings, kept across runs
- New `screen_findings` and `screen_runs`, `GET /admin/screens`, `POST /admin/screens/report` and `/dismiss`; `agent_pack::screens::reconcile` marks findings new, seen, fixed or back, and only calls one fixed when the run looked at every cell it was seen on.
- `npm run review -- --upload` sends a run to the page. The page filters by status, width, theme and screen, shows the evidence, and "Prepare a fix" fills the Extend change brief.
