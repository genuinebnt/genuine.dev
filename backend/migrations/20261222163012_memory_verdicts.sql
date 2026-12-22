-- What the assistant already judged about the owner's notes (docs/AGENT-PLAN.md §54, clean-up): whether two notes disagree, or
-- whether the style sheet already says one. Kept so the same pair is not sent to the model twice. Additive: a new table only.
-- `key` is a digest of the words that were compared, so an edited note or sheet is judged again. The rows go with their notes:
-- a verdict quotes them.

create table agent_memory_verdicts (
    key text primary key,
    memory_id uuid not null references agent_memories (id) on delete cascade,
    -- The other note of the pair; null when the note was held against the style sheet.
    other_id uuid references agent_memories (id) on delete cascade,
    verdict jsonb not null,
    judged_at timestamptz not null default now()
);

create index agent_memory_verdicts_memory on agent_memory_verdicts (memory_id);
create index agent_memory_verdicts_other on agent_memory_verdicts (other_id) where other_id is not null;
