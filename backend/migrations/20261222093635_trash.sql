-- What the owner deleted, kept whole for 30 days so it can be put back (Library → Trash).
-- `snapshot` holds every row the deletion took, by table: {"documents": [...], "comments": [...]}.
create table trash (
    -- The deleted thing's own id, so what points at it by id can find it here.
    id uuid primary key,
    kind text not null check (kind in ('document', 'comment', 'image')),
    title text not null,
    -- Where it was: a page's address, whose comment on which post, an image's address.
    place text not null,
    snapshot jsonb not null,
    deleted_at timestamptz not null default now()
);

create index trash_deleted_at_idx on trash (deleted_at desc);
