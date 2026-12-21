## Forget by scope for the assistant's memory (plan §54)
- `GET /admin/agent/memories/scopes` counts the notes per scope (everyday, each series, each post); `POST /admin/agent/memories/forget` moves one scope, or everything, to the Trash and drops the notes' vectors in the same statement, so nothing of them is recalled or matched by meaning while they wait. The daily job deletes them after 30 days. A restored note is embedded again by the next run.
- The Memory page's Clean up panel gains the board's Forget row: one button per scope with its count, and Everything; pressing one asks first, saying what goes, for how long and what stays.
- Test: a forgotten scope is counted, trashed, loses its vectors and is never recalled, while other scopes stay (`tests/agent_memory.rs`).
