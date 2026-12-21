-- A run can be started by a tool of another run (docs/AGENT-PLAN.md §62 C1): its parent is recorded so the child's
-- log can be followed from the run that asked for it. Additive: one nullable column; the child's steps are in the same
-- `agent_run_steps` table as any run's.
alter table agent_runs add column parent_run_id uuid references agent_runs (id);

create index agent_runs_by_parent on agent_runs (parent_run_id) where parent_run_id is not null;
