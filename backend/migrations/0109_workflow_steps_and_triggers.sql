-- Workflow steps and triggers beyond the first cut (docs/AGENT-PLAN.md §45). Additive: two new tables, and two CHECK lists on
-- `agent_workflow_slots` widened (no row changes), so existing slots stay valid.
--
-- `agent_workflow_timers` is the durable timer of a `wait` step: the run's whole position is stored as JSON, the slot is
-- 'sleeping', and any server picks it up when `wake_at` has passed. Nothing sleeps in memory.
-- `agent_workflow_step_runs` is what each step of each run did: the answers and costs a dry run replays and the per-step
-- cost of a run's history.
-- `agent_workflow_state` remembers whether a state trigger's question held last time, so only the move from false to true
-- starts a run.

alter table agent_workflow_slots drop constraint agent_workflow_slots_trigger_check;
alter table agent_workflow_slots add constraint agent_workflow_slots_trigger_check
    check (trigger in ('schedule', 'event', 'manual', 'idle', 'state', 'chained'));

alter table agent_workflow_slots drop constraint agent_workflow_slots_state_check;
alter table agent_workflow_slots add constraint agent_workflow_slots_state_check
    check (state in ('due', 'waiting', 'running', 'sleeping', 'done', 'failed', 'skipped', 'missed', 'stopped'));

create table agent_workflow_timers (
    slot_id uuid primary key references agent_workflow_slots (id) on delete cascade,
    wake_at timestamptz not null,
    resume jsonb not null
);

create index agent_workflow_timers_by_wake on agent_workflow_timers (wake_at);

create table agent_workflow_step_runs (
    id bigint generated always as identity primary key,
    slot_id uuid not null references agent_workflow_slots (id) on delete cascade,
    step_id text not null,
    kind text not null,
    outcome text not null check (outcome in ('ok', 'failed', 'decided')),
    detail text not null default '',
    answer text,
    cost_micros bigint not null default 0,
    at timestamptz not null default now()
);

create index agent_workflow_step_runs_by_slot on agent_workflow_step_runs (slot_id, id);

create table agent_workflow_state (
    workflow_id uuid primary key references agent_workflows (id) on delete cascade,
    holds boolean not null,
    evaluated_at timestamptz not null default now()
);
