## Pages keep answering while the assistant is busy

- Assistant runs, routines and drafting use database connections of their own (three, `AGENT_DB_MAX_CONNECTIONS`), so they
  can no longer hold the ones pages need (ADR 2026-12-22-run-connections, AGENT-PLAN §23).
- Tests hold every connection of one side and check the other: the article list answers, and a run starts, is stopped and is kept.
