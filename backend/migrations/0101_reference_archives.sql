-- What the Wayback Machine had for a reference's address when it was last asked (AGENT-PLAN §65.1 R4).
-- One row per address; a row with no archived_url records "asked, no copy" so a dead link is not asked about every run.
create table reference_archives (
    url          text primary key,
    archived_url text,
    archived_at  timestamptz,
    checked_at   timestamptz not null default now()
);
