-- Answers the readers' helper has already given, so the same question about the same text is not paid for twice
-- (docs/AGENT-PLAN.md §42.1). The key is a hash of everything the answer depends on; the question itself is not stored.
create table agent_guest_answers (
    key text primary key,
    answer text not null,
    -- How many readers were served from this row instead of by the model.
    hits integer not null default 0,
    made_at timestamptz not null default now()
);
create index agent_guest_answers_made_at on agent_guest_answers (made_at);
