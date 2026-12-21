-- Which skill texts a run was given (docs/AGENT-PLAN.md §3): the skill's name and the hash of its whole text, noted each time
-- the run loaded it. Additive: one new table.
create table agent_run_skills (
    run_id uuid not null,
    skill text not null,
    -- The version agent-spec computes from the whole text, so a changed wording is a different row.
    version text not null,
    first_loaded_at timestamptz not null default now(),
    -- No foreign key, as with agent_artifacts: a run's row and its notes leave on their own schedules (retention.rs).
    primary key (run_id, skill, version)
);

create index agent_run_skills_loaded on agent_run_skills (first_loaded_at);
