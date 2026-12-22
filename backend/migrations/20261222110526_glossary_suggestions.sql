-- Glossary terms suggested from published pages. A suggestion is a stored proposal like the others, so it joins the
-- inbox and is remembered once answered. Widening a check only: every stored row already satisfies it.
alter table agent_proposals drop constraint agent_proposals_kind_check;
alter table agent_proposals add constraint agent_proposals_kind_check
    check (kind in ('replace_text', 'glossary_term'));

-- Which text of each published page has been read, so an unchanged page is never sent to the model twice.
create table glossary_scans (
    document_id     uuid primary key references documents (id) on delete cascade,
    -- The page's `updated_at` when it was read, and a hash of the running text that was read.
    page_updated_at timestamptz not null,
    text_hash       text not null,
    -- The model could not be asked or its answer could not be read; the page is tried again later.
    failed          boolean not null default false,
    scanned_at      timestamptz not null default now()
);
