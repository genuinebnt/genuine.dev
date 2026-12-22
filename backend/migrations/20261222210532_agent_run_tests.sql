-- Runs the owner saved as tests (docs/AGENT-PLAN.md §14). Each keeps its own copy of the run's log, because the log itself
-- goes after 30 days, and is played again under the rules of the day whenever the list is opened. Additive.
create table agent_run_tests (
    id          uuid primary key default gen_random_uuid(),
    -- Not a reference: a run's row goes after a year and the test stays.
    source_run  uuid not null unique,
    -- Set when it was drafted from a cause several runs shared. Such a test passes once the run no longer ends that way.
    cause       text,
    prompt      text not null,
    agent       text,
    mode        text,
    -- Whether preferences were being changed without a card ("Turn on and tell me") when it was saved.
    cardless    boolean not null default false,
    log         jsonb not null,
    -- What the code decided, call by call, when the run was saved.
    course      jsonb not null,
    created_at  timestamptz not null default now()
);
