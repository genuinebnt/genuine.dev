-- Conversations (docs/AGENT-PLAN.md §71.1): what a person asked, what was answered, and what waits to be asked. Additive: new
-- tables only. Needs the `vector` extension (pgvector), for looking through past turns by meaning.
create extension if not exists vector;

create table agent_threads (
    id              uuid primary key,
    title           text not null,
    -- What it was started over, in the host's words.
    about_scope     text,
    about_ref       text,
    pinned          boolean not null default false,
    -- What the person took out of what the model is given, by name.
    left_out        text[] not null default '{}',
    -- The older turns in short, and when the last turn it covers was asked.
    summary         text,
    summary_through timestamptz,
    archived_at     timestamptz,
    deleted_at      timestamptz,
    paused_at       timestamptz,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now(),
    constraint agent_threads_about_pairs check ((about_scope is null) = (about_ref is null))
);

create table agent_thread_turns (
    run_id       uuid primary key,
    thread_id    uuid not null references agent_threads (id) on delete cascade,
    -- The turn it follows: turns are a tree, since a person can go another way from any of them.
    after_run    uuid references agent_thread_turns (run_id) on delete set null,
    prompt       text not null,
    given        jsonb not null default '[]',
    status       text not null default 'running' check (status in ('running', 'finished', 'failed', 'stopped')),
    answer       text,
    findings     jsonb not null default '[]',
    outside_text boolean not null default false,
    -- What it offered the person to act on, by name.
    covers       text[] not null default '{}',
    flagged_at   timestamptz,
    flag_note    text not null default '',
    created_at   timestamptz not null default now(),
    search_tsv   tsvector generated always as (to_tsvector('english', prompt || ' ' || coalesce(answer, ''))) stored
);

-- The turn a conversation now ends at.
alter table agent_threads add column tip_run uuid references agent_thread_turns (run_id) on delete set null;

create index agent_thread_turns_by_thread on agent_thread_turns (thread_id, created_at);
create index agent_thread_turns_after on agent_thread_turns (after_run);
create index agent_thread_turns_search_idx on agent_thread_turns using gin (search_tsv);

create table agent_turn_vectors (
    run_id    uuid primary key references agent_thread_turns (run_id) on delete cascade,
    -- Vectors of two models are never compared.
    model     text not null,
    embedding vector(1024) not null,
    made_at   timestamptz not null default now()
);

-- What a clearing set aside, until it is taken back or carried out.
create table agent_thread_clears (
    id              uuid primary key,
    thread_id       uuid not null references agent_threads (id) on delete cascade,
    summary         text,
    summary_through timestamptz,
    runs            uuid[] not null default '{}',
    -- What the host set aside elsewhere with it.
    memories        uuid[] not null default '{}',
    cleared_at      timestamptz not null default now()
);

create index agent_thread_clears_thread on agent_thread_clears (thread_id);
create index agent_thread_clears_due on agent_thread_clears (cleared_at);

create table agent_waiting_messages (
    -- The run the message starts when its turn comes.
    run_id     uuid primary key,
    owner_id   uuid not null,
    thread_id  uuid not null references agent_threads (id) on delete cascade,
    request    jsonb not null,
    claimed_at timestamptz,
    problem    text,
    created_at timestamptz not null default now()
);

create index agent_waiting_messages_by_thread on agent_waiting_messages (thread_id, created_at);

-- Every turn a conversation holds: its own, and those of the one it was copied from that lead to them.
create function agent_turns_of(thread uuid) returns table (run_id uuid)
language sql stable as $$
    with recursive held as (
        select t.run_id, t.after_run from agent_thread_turns t where t.thread_id = thread
        union
        select t.run_id, t.after_run from agent_threads h join agent_thread_turns t on t.run_id = h.tip_run where h.id = thread
        union
        select t.run_id, t.after_run from agent_thread_turns t join held on t.run_id = held.after_run
    )
    select held.run_id from held
$$;

-- The turns that lead to `last_run`, itself included, in no order.
create function agent_turns_to(last_run uuid) returns table (run_id uuid)
language sql stable as $$
    with recursive walked as (
        select t.run_id, t.after_run from agent_thread_turns t where t.run_id = last_run
        union
        select t.run_id, t.after_run from agent_thread_turns t join walked on t.run_id = walked.after_run
    )
    select walked.run_id from walked
$$;
