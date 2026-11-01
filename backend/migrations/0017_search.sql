-- Search (docs/redesign IMPLEMENTATION §4.8): full text over the whole page, and code.
--
-- `search_text` is the page's prose as a reader sees it (rendered alongside
-- `body_html`, code blocks left out). The tsvector weighs the title above the
-- summary above the body, so a title hit ranks first.
alter table documents drop column search_tsv;
alter table documents add column search_text text not null default '';
alter table documents add column search_tsv tsvector generated always as (
    setweight(to_tsvector('english', title), 'A')
    || setweight(to_tsvector('english', coalesce(summary, '')), 'B')
    || setweight(to_tsvector('english', search_text), 'C')
) stored;
create index documents_search_idx on documents using gin (search_tsv);

-- Fenced code blocks, rewritten on every save like `document_links`. Code is
-- searched by substring (identifiers, `SKIP LOCKED`), which a trigram index
-- serves; stemming would mangle it.
create extension if not exists pg_trgm;
create table document_code_blocks (
    document_id uuid not null references documents (id) on delete cascade,
    position    int not null,
    language    text not null,
    filename    text,
    code        text not null,
    primary key (document_id, position)
);
create index document_code_blocks_code_idx on document_code_blocks using gin (code gin_trgm_ops);
