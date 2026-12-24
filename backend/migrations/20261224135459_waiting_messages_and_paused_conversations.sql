-- Messages that wait to be started are kept by the server, so closing the tab loses nothing (docs/AGENT-PLAN.md §41), and a
-- whole conversation can be paused or copied (§54). Additive only: see docs/DEPLOY.md.

create table agent_waiting_messages (
    -- The run the message starts when its turn comes, chosen as it is sent so the page can follow it from then on.
    run_id uuid primary key,
    owner_id uuid not null,
    thread_id uuid not null references agent_threads (id) on delete cascade,
    -- The start request as it was sent, with everything that goes with the message.
    request jsonb not null,
    -- Set while the server is starting it; an old one was left by a server that went down in between.
    claimed_at timestamptz,
    -- Why it could not be started; the owner sends it again or takes it back.
    problem text,
    created_at timestamptz not null default now()
);

create index agent_waiting_messages_by_thread on agent_waiting_messages (thread_id, created_at);

alter table agent_threads
    -- Paused by the owner: nothing that waits in it starts until they go on with it.
    add column paused_at timestamptz;

-- Every turn a conversation holds: its own, and those of the conversation it was copied from that lead to them.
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
