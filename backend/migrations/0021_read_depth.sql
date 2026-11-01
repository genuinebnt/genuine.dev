-- How far each page view was read, and a per-view id so one view is one row.
--
-- The beacon now reports a view twice: when it opens (so "reading now" can see it)
-- and when it closes (read time plus the deepest quarter reached). `view_id` is the
-- browser's random id for that view; the closing report updates the opening row.
-- Rows written before this migration keep both columns null and count as unknown
-- depth, never as "did not read".

alter table page_views
    add column view_id uuid,
    -- The deepest quarter of the page the reader scrolled past: 0, 25, 50, 75 or 100.
    add column depth smallint check (depth in (0, 25, 50, 75, 100));

create unique index page_views_view_id_idx on page_views (view_id) where view_id is not null;
