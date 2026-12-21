-- A run start's client request key (docs/AGENT-PLAN.md §63 H1): the key a double tap, a retry or a reconnect sends again
-- maps to the run the first request started, so a second request never starts a second run or a second charge.
-- Additive; no existing table changes.
create table agent_run_requests (
    owner_id uuid not null,
    request_key text not null,
    run_id uuid not null,
    created_at timestamptz not null default now(),
    primary key (owner_id, request_key)
);

create index agent_run_requests_created_idx on agent_run_requests (created_at);
