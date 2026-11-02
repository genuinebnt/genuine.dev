-- Which seed items production has already received (ADR-065).
--
-- The backend seeds missing demo content on every start, and the seed must
-- never undo the owner's work. Skipping slugs that exist protects an edit; this
-- table protects a delete: once a seed document or series has been inserted, or
-- found already present, it is recorded here and never inserted again, so a
-- seed post the owner removed stays removed.
create table seeded_items (
    -- `document:<slug>` or `series:<slug>`.
    key        text        primary key,
    seeded_at  timestamptz not null default now()
);
