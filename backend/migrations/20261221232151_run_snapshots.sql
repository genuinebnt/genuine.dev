-- A finished run exported for readers (docs/AGENT-PLAN.md §63 H7): a scrubbed copy of what it did, named by the hash of its
-- content, so a post that shows it never points at something that can change. Nothing here reads or changes a run's own log.
create table agent_run_snapshots (
    hash       text primary key,
    snapshot   jsonb not null,
    created_at timestamptz not null default now()
);
