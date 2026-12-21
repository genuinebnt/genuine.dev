-- A tag's description: one sentence readers see where the Articles page filters by that tag.
-- Tags themselves stay in documents.metadata, so the text is keyed by the tag as spelled there.
-- An empty description means none; a row is never deleted, so an old description survives a
-- rename (the new tag gets a copy) and a tag that comes back finds its text again.
create table tag_descriptions (
    tag         text primary key,
    description text not null default '' check (char_length(description) <= 280),
    updated_at  timestamptz not null default now()
);
