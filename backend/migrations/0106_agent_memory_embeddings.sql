-- Recall of the assistant's memories by meaning (docs/AGENT-PLAN.md §5). Additive: two nullable columns on `agent_memories`.
-- A memory without a vector is simply not found by similarity (it still matches by words), so nothing has to be backfilled
-- before this ships; the server embeds the ones that lack a vector, with the model currently configured, the next time a run
-- starts. `embedding_model` is kept per row for the reason `document_embeddings.model` is: vectors of another model live in
-- another space and must never be compared with the question's.

alter table agent_memories
    add column embedding vector(1024),
    add column embedding_model text;

create index agent_memories_embedding_idx on agent_memories
    using hnsw (embedding vector_cosine_ops) where embedding is not null;
