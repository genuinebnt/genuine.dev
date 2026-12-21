-- What running tools said (progress, partial results and changed heartbeats), kept after the live stream is gone so a run's
-- trace can be read later (docs/AGENT-PLAN.md §53). Kept as long as the run's step log. Additive: one new table.
create table agent_run_frames (
    id bigserial primary key,
    run_id uuid not null,
    at timestamptz not null default now(),
    kind text not null,
    frame jsonb not null
);
create index agent_run_frames_run on agent_run_frames (run_id, id);
