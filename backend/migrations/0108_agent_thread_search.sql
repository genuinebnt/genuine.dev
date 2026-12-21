-- Search over the assistant's past conversations (docs/AGENT-PLAN.md §5 "Past-run search"). Additive: one generated column and
-- an index on `agent_thread_turns`. The text searched is what the owner asked and the answer the assistant gave, the same words
-- the history list shows; the run log is not read.

alter table agent_thread_turns
    add column search_tsv tsvector generated always as (
        to_tsvector('english', prompt || ' ' || coalesce(answer, ''))
    ) stored;

create index agent_thread_turns_search_idx on agent_thread_turns using gin (search_tsv);
