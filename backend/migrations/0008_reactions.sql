-- Reactions (Phase 6): anonymous emoji reactions on posts, deduped per reactor.
-- `reactor` is a client-generated persistent id (localStorage) — not identifying;
-- the unique constraint makes a reaction a per-reactor toggle.

create table reactions (
    id          uuid        primary key default gen_random_uuid(),
    document_id uuid        not null references documents (id) on delete cascade,
    kind        text        not null,
    reactor     text        not null,
    created_at  timestamptz not null default now(),
    unique (document_id, kind, reactor)
);

create index reactions_document_idx on reactions (document_id);
