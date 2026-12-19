-- The assistant's conversations (docs/AGENT-PLAN.md §41): a thread is a list of runs, one turn per run. Additive: new tables only.
-- The run log stays the source of truth for what a run did; a turn keeps only what the owner typed and the answer text, so the
-- history list and the model's earlier context do not have to replay a log.

create table agent_threads (
    id uuid primary key,
    title text not null,
    pinned boolean not null default false,
    archived_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table agent_thread_turns (
    run_id uuid primary key,
    thread_id uuid not null references agent_threads (id) on delete cascade,
    prompt text not null,
    -- Null while the run goes on; what was said so far when it was stopped.
    answer text,
    status text not null default 'running' check (status in ('running', 'finished', 'failed', 'stopped')),
    created_at timestamptz not null default now()
);

create index agent_thread_turns_by_thread on agent_thread_turns (thread_id, created_at);
create index agent_threads_recent on agent_threads (archived_at, pinned desc, updated_at desc);
