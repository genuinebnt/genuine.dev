-- Additive only: see docs/DEPLOY.md.
--
-- What the owner cut from a draft (EditorRoom board, section 3): a paragraph or block that was deleted, or that an accepted
-- cut removed, kept beside the document so it can be searched and put back. Readers never see it. The editor makes the id, so
-- a repeated send is one row. A cutting that is put back or deleted is not removed: `removed_at` marks it.
create table document_cuttings (
    id            uuid primary key,
    document_id   uuid not null references documents (id) on delete cascade,
    body_markdown text not null,
    -- The heading it stood under, empty before the first one, and the words of the block it followed: where to put it back.
    section       text not null default '',
    after_text    text not null default '',
    -- What removed it when it was not the author's own delete, such as "Cut to 1,500 words".
    origin        text,
    created_at    timestamptz not null default now(),
    removed_at    timestamptz
);

create index document_cuttings_kept_idx on document_cuttings (document_id, created_at desc) where removed_at is null;
