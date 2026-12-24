-- Changes the assistant suggests and a person answers later (docs/AGENT-PLAN.md §71.1). Additive: one new table.

create table agent_proposals (
    id                  uuid primary key,
    -- The run that suggested it; null when none did.
    run_id              uuid,
    source              text not null,
    kind                text not null,
    -- What it changes, in the host's terms.
    target              text not null,
    payload             jsonb not null,
    -- The version of the target it was written against.
    base_revision_id    uuid,
    state               text not null default 'pending' check (state in ('pending', 'accepted', 'rejected', 'stale')),
    -- Why it went stale, or what there is to say about how it was made.
    reason              text,
    -- What accepting it made: the host's record of the change, and the version of the target it left.
    journal_id          uuid,
    applied_revision_id uuid,
    created_at          timestamptz not null default now(),
    decided_at          timestamptz
);

create index agent_proposals_pending_idx on agent_proposals (created_at desc) where state = 'pending';
create index agent_proposals_target_idx on agent_proposals (target, created_at desc);
