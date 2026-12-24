-- What the assistant was asked to keep in mind. A note holds everywhere (`scope` is 'global') or is about one thing, named by a
-- kind and a reference that are the host's own words.
create table agent_memories (
    id uuid primary key,
    body text not null check (body <> ''),
    scope text not null default 'global',
    scope_ref text,
    state text not null default 'approved' check (state in ('proposed', 'approved', 'rejected')),
    always boolean not null default false,
    source_run uuid,
    origin text,
    uses integer not null default 0,
    last_used_at timestamptz,
    trashed_at timestamptz,
    embedding vector(1024),
    embedding_model text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check ((scope = 'global') = (scope_ref is null))
);
create index agent_memories_listing on agent_memories (trashed_at, created_at desc);
create index agent_memories_embedding_idx on agent_memories using hnsw (embedding vector_cosine_ops)
    where embedding is not null;

-- Which run was shown which note.
create table agent_memory_recalls (
    run_id uuid not null,
    memory_id uuid not null references agent_memories (id) on delete cascade,
    recalled_at timestamptz not null default now(),
    primary key (run_id, memory_id)
);
create index agent_memory_recalls_by_memory on agent_memory_recalls (memory_id, recalled_at desc);
