-- What the owner thought of an answer, and the rules that came of it (docs/redesign/ReplyRateSearch.html). Additive only.
--
-- "This was wrong" is not here: it stays the mark on the turn (flagged_at, flag_note). A row with no reason is a bare thumb.
create table agent_answer_ratings (
    run_id   uuid        primary key references agent_thread_turns (run_id) on delete cascade,
    good     boolean     not null,
    reason   text,
    rated_at timestamptz not null default now()
);

create index agent_answer_ratings_reason on agent_answer_ratings (reason, rated_at) where reason is not null;

-- Which memory holds a rule, so that it is still that rule after the owner changed its words.
create table agent_answer_rules (
    rule      text primary key,
    memory_id uuid not null references agent_memories (id) on delete cascade
);
