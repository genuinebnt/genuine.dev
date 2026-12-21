-- The inbound trigger of a workflow (docs/AGENT-PLAN.md §45, Triggers): the owner's own tool calls a private address with a
-- token and a run starts. Additive: one CHECK list on `agent_workflow_slots` widened (no row changes) and one new table.
--
-- Only the SHA-256 of a token is stored, so a database copy cannot start a run; the token is shown once when it is made.
-- The hourly limit is counted from the slots the token made, so a leaked token cannot start more than that an hour.

alter table agent_workflow_slots drop constraint agent_workflow_slots_trigger_check;
alter table agent_workflow_slots add constraint agent_workflow_slots_trigger_check
    check (trigger in ('schedule', 'event', 'manual', 'idle', 'state', 'chained', 'inbound'));

create table agent_workflow_tokens (
    workflow_id uuid primary key references agent_workflows (id) on delete cascade,
    token_hash text not null unique,
    created_at timestamptz not null default now(),
    last_used_at timestamptz
);
