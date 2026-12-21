-- Agent specs the owner wrote in Settings > Agent specs (docs/redesign board A11, plan §36). One row per version, never
-- edited: rolling back is saving an older text as the next version.
create table agent_specs (
    name       text        not null,
    version    integer     not null check (version >= 1),
    toml       text        not null,
    content_hash text      not null,
    note       text        not null default '',
    created_at timestamptz not null default now(),
    primary key (name, version)
);
