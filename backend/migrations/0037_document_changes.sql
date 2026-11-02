-- "What changed" (ReaderPlus board): the one-line notes the author writes when a published
-- document changes in a way its readers should hear about. Kept apart from
-- document_revisions, which autosave fills and pruning trims, so a note outlives the
-- versions around it. `noted_on` is the day the note shows under.
create table document_changes (
    id          uuid primary key,
    document_id uuid not null references documents (id) on delete cascade,
    noted_on    date not null,
    note        text not null,
    created_at  timestamptz not null default now()
);

create index document_changes_doc_idx on document_changes (document_id, created_at desc);
