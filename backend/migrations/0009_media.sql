-- Media library.
--
-- Stored filenames are random (uuid v7), which deliberately leaks nothing about the
-- original file — but that also means the disk alone can't answer "what was this?".
-- Record each upload here so the library can show the original name, type and size,
-- and so Postgres stays the single source of truth for content.

create table media (
    id            uuid primary key,
    url           text        not null unique,
    original_name text        not null,
    mime          text        not null,
    byte_size     bigint      not null check (byte_size >= 0),
    created_at    timestamptz not null default now()
);

-- The library lists newest-first.
create index media_created_at_idx on media (created_at desc);
