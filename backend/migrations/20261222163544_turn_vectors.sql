-- Search of past chats and routine runs by meaning (docs/AGENT-PLAN.md §5, §9). Additive: one new table. A turn without a vector
-- is still found by its words, so nothing has to be backfilled first; the server embeds the missing ones in the background.
-- `model` is kept per row because vectors of two models must never be compared. No vector index: the scan is exact, as for
-- pages (ADR 2026-12-22-hybrid-retrieval-exact-scan). A vector goes with its turn.

create table agent_turn_vectors (
    run_id uuid primary key references agent_thread_turns (run_id) on delete cascade,
    model text not null,
    embedding vector(1024) not null,
    made_at timestamptz not null default now()
);
