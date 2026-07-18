-- RAG over the content corpus (ADR-026). `model` is stored per-row, not just
-- configured globally, so a future embedding-provider/dimension change can't
-- silently mix incompatible vectors in one similarity search — the retrieval
-- query filters on the currently-configured model.
--
-- Dimension is fixed at 1024, not the more common 1536: Voyage AI's Matryoshka
-- models only accept a discrete output_dimension of {256, 512, 1024, 2048},
-- not an arbitrary value, while OpenAI's `text-embedding-3-*` models can
-- truncate to any dimension up to their native size — so 1024 is the largest
-- value both configurable embedding providers can actually produce.

create extension if not exists vector;

-- `document` carries a self-contained retrieval payload (title, slug,
-- chunk_text) alongside the normalized columns below — rig-postgres's
-- `PostgresVectorStore::top_n` reads a fixed `(id, document, embedding)`
-- shape with no join, so attribution has to be denormalized onto the row
-- itself rather than looked up from `documents` at query time (ADR-026
-- addendum). Kept fresh for free: every save re-embeds unconditionally,
-- so a title edit's next save rewrites this along with everything else.
create table document_embeddings (
    id           uuid primary key,
    document_id  uuid not null references documents (id) on delete cascade,
    chunk_index  int not null,
    chunk_text   text not null,
    document     jsonb not null,
    embedding    vector(1024) not null,
    model        text not null,
    created_at   timestamptz not null default now()
);

create index document_embeddings_document_id_idx on document_embeddings (document_id);

create index document_embeddings_embedding_idx on document_embeddings
    using hnsw (embedding vector_cosine_ops);
