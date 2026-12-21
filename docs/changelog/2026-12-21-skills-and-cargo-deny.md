## Skills and cargo deny
- The assistant has skills: `voice` (the interface's wording rules, from `docs/VOICE.md`) and `editor-review` (how to review a post, in the order the editor's own review follows). The prompt lists their names; `skills.load` returns a body when a task fits. Owner only. Why: rules cost context only when used.
- `scripts/check-skills.py` runs in CI: front matter, name matches file, Verification section, links name files that exist, every file is listed by one contract.
- `backend/deny.toml` and a CI step run `cargo deny check bans licenses sources`: licences from an allow list, only registry sources, and `sqlx`, `rig-*` and `axum` only under the crates that own them. Why: a new dependency edge into a domain crate fails before review.
