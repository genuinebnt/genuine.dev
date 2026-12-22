-- Why a run ended badly, and the regression test cases drafted from runs that ended the same way
-- (docs/AGENT-PLAN.md §63 H3). Additive: an older run simply has no cause and is left out of the clusters.
alter table agent_runs add column cause text;

create table agent_eval_cases (
    id         uuid primary key default gen_random_uuid(),
    -- One case per cause: a cluster that keeps growing does not draft a second one.
    cause      text not null unique,
    source_run uuid references agent_runs(id),
    -- The owner's own question from the run, so the case replays something they really asked.
    prompt     text not null,
    expectation text not null,
    state      text not null default 'proposed' check (state in ('proposed', 'kept', 'dismissed')),
    created_at timestamptz not null default now(),
    decided_at timestamptz
);
