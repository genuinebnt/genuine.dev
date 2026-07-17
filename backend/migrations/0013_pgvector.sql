-- RAG over the content corpus (ADR-026). `model` is stored per-row, not just
-- configured globally, so a future embedding-provider/dimension change can't
-- silently mix incompatible vectors in one similarity search — the retrieval
-- query filters on the currently-configured model.

create extension if not exists vector;

create table document_embeddings (
    id           uuid primary key,
    document_id  uuid not null references documents (id) on delete cascade,
    chunk_index  int not null,
    chunk_text   text not null,
    embedding    vector(1536) not null,
    model        text not null,
    created_at   timestamptz not null default now()
);

create index document_embeddings_document_id_idx on document_embeddings (document_id);

create index document_embeddings_embedding_idx on document_embeddings
    using hnsw (embedding vector_cosine_ops);
