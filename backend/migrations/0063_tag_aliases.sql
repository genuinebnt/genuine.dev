-- Old tag spellings that now mean another tag. Written when tags are merged or renamed so an
-- old tag link still lands on the surviving tag. Tags themselves stay in documents.metadata.
create table tag_aliases (
    alias      text primary key,
    tag        text not null,
    created_at timestamptz not null default now(),
    check (alias <> tag)
);

create index tag_aliases_tag_idx on tag_aliases (tag);
