## Tool use over 30 days on the Packs screen
- `infra/agent/tool_usage.rs` and `GET /admin/agent/tools/usage`: how often each tool was asked for in the last 30 days, counted from the run log's `model_finished` steps (a `tool_result` step names only the call). Failed and refused calls count: the number says what the assistant reached for.
- Packs and agents: each pack card shows "Used", each tool row its count (board A11 "Used 30 d"). A failed fetch leaves the counts out.
- Postgres test `tests/agent_tool_usage.rs`; vitest for the wording. Not run in a browser.
