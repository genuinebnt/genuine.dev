-- Additive only: see docs/DEPLOY.md.
--
-- What the owner and the assistant said about one item of a post in the editor (AskOnItem board): each turn, and every version
-- the assistant wrote of the item, so that a version is still there after the post was closed. Readers never see it. The editor
-- makes the id and the shape of `talk`; the server only keeps it. `updated_at` says which ones to let go when a post has too many.
create table document_item_talks (
    id          uuid primary key,
    document_id uuid not null references documents (id) on delete cascade,
    talk        jsonb not null,
    updated_at  timestamptz not null default now()
);

create index document_item_talks_document_idx on document_item_talks (document_id, updated_at desc);
