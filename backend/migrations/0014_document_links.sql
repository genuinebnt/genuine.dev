-- Authored `[[wikilink]]` edges between documents (ADR-032) — the substrate
-- behind backlinks and the `/graph` view.
--
-- The target is stored as a **slug**, not a foreign key, and resolved by join
-- at read time. A wikilink to a page that doesn't exist yet is a normal state
-- in a digital garden (you link forward, then write the page), so the schema
-- has to be able to hold it. A nullable `to_document_id` would express the
-- same thing but would then need backfilling the moment the target is
-- created; joining on `slug` is always current for free, and the only thing
-- left stale is the referrer's cached `body_html` — which `SaveDocument`
-- re-renders when a link's target is newly created.
create table document_links (
    from_document_id uuid not null references documents (id) on delete cascade,
    to_slug          text not null,
    -- What the reader sees. `[[slug]]` stores the slug, `[[slug|label]]` the
    -- label — kept so the graph can name an edge's destination even when that
    -- destination has no row in `documents` to take a title from.
    label            text not null,
    primary key (from_document_id, to_slug)
);

-- Backlinks ("what links here") read by target slug, so the reverse direction
-- needs its own index — the primary key only covers the forward one.
create index document_links_to_slug_idx on document_links (to_slug);
