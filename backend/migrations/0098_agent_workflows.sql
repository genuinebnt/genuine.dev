-- Saved routines that run on a trigger (docs/AGENT-PLAN.md §45). Additive: three new tables.
--
-- `agent_workflows` holds each routine's live definition; `agent_workflow_versions` every version it has had, so a run can
-- say which one it used and an earlier one can be read back; `agent_workflow_slots` is the list of times a routine was
-- due, one row each. The unique `key` is what makes a restart, a second server or a retried event unable to start the same
-- slot twice: a schedule slot is keyed by its due time, an event slot by the event's id.

create table agent_workflows (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    -- A new routine is off until the owner turns it on.
    enabled boolean not null default false,
    version integer not null default 1,
    definition jsonb not null,
    hash text not null,
    -- Slots of a schedule trigger are only made for times after this: when the routine was switched on or its rule changed.
    schedule_from timestamptz not null default now(),
    consecutive_failures integer not null default 0,
    disabled_reason text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table agent_workflow_versions (
    workflow_id uuid not null references agent_workflows (id) on delete cascade,
    version integer not null,
    definition jsonb not null,
    hash text not null,
    created_at timestamptz not null default now(),
    primary key (workflow_id, version)
);

create table agent_workflow_slots (
    id uuid primary key default gen_random_uuid(),
    workflow_id uuid not null references agent_workflows (id) on delete cascade,
    key text not null unique,
    trigger text not null check (trigger in ('schedule', 'event', 'manual')),
    due_at timestamptz not null,
    -- The event that started it, for `{{event}}` in a step.
    event jsonb,
    version integer not null,
    state text not null default 'due'
        check (state in ('due', 'waiting', 'running', 'done', 'failed', 'skipped', 'missed', 'stopped')),
    -- Why it was skipped, missed or failed, in words for the owner.
    note text,
    thread_id uuid,
    run_ids uuid[] not null default '{}',
    cost_micros bigint not null default 0,
    started_at timestamptz,
    ended_at timestamptz,
    created_at timestamptz not null default now()
);

create index agent_workflow_slots_pending on agent_workflow_slots (due_at) where state in ('due', 'waiting');
create index agent_workflow_slots_by_workflow on agent_workflow_slots (workflow_id, due_at desc);
