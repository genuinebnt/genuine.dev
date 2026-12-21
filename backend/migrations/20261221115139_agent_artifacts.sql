-- Results a tool returned that were too long to put in front of the model (docs/AGENT-PLAN.md §7, §11). The run keeps the
-- text; the model gets a handle and a preview and reads pieces back. Additive: one new table.
create table agent_artifacts (
    id uuid primary key,
    -- The run that made it; only that run may read it. No foreign key: a run's row and its artifacts leave on their own
    -- schedules (retention.rs), and a tool called outside a driven run has no row.
    run_id uuid not null,
    -- 'text' for a string result, 'json' for anything else (stored compact).
    kind text not null check (kind in ('text', 'json')),
    content text not null,
    size_bytes integer not null,
    -- SHA-256 of the content in hex, so a reader can tell two artifacts hold the same thing.
    content_sha256 text not null,
    created_at timestamptz not null default now()
);

create index agent_artifacts_run on agent_artifacts (run_id);
create index agent_artifacts_created on agent_artifacts (created_at);
