-- The agent harness's run log (docs/AGENT-PLAN.md §7, §33). Additive: new tables only.
-- A host copies this file into its own numbered migrations; the crate's tests apply it to an empty database.

create table agent_runs (
    id uuid primary key,
    created_at timestamptz not null default now()
);

-- One row per state-machine event, with the messages recorded with it. `(run_id, seq)` is the log's order:
-- a duplicate or a gap is refused by the adapter, and the primary key is the last line of defence.
create table agent_run_steps (
    run_id uuid not null references agent_runs (id),
    seq bigint not null check (seq >= 0),
    at_ms bigint not null,
    kind text not null,
    payload jsonb not null,
    recorded_at timestamptz not null default now(),
    primary key (run_id, seq)
);
