## What AI costs is kept behind an interface, and a check keeps it so

- **`agent_ports::stores::UsageStore`**, with a version in memory (`agent-testkit`) and this app's own over `ai_calls`. Both pass `usage_store_conformance`. The month's cap, the readers' share, the limits on searches and pictures and an audience's quota all ask it the same question. Nothing the owner sees changes (ADR 2026-12-24-assistant-stores-behind-traits, plan §71.1).
- **`scripts/check-store-sql.py` runs in CI** and fails when SQL names a table of the proposals, conversations, memory or usage store anywhere but in the store. The files that still may, such as the backup and the reports, are listed with the reason.
- **The names in the jobs tray and the questions that memories are suggested from** come from the conversation store (`by_run`, `finished_after`) instead of SQL of their own.
