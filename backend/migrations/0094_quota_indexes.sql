-- Quota counting (docs/AGENT-PLAN.md §66 review 5): admission now counts an audience's runs in the last day and its tool
-- calls in the last minute. Additive: two indexes, no change to any stored row.

create index agent_runs_audience_created on agent_runs (audience, created_at);

-- Only tool results are counted, so the index holds one row per tool call and nothing else.
create index agent_run_steps_tool_results on agent_run_steps (recorded_at) where kind = 'tool_result';
