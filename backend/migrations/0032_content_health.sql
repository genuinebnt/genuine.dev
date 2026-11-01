-- Content health (AuthorTools board): what the background checker last learned about
-- the outside world. Both tables are caches keyed by what was checked; the posts that
-- contain each link or pin each crate are read from the documents at report time.

-- One row per external URL seen in a published page. `status` is the HTTP status, or
-- null when no answer came back (`error` says why).
create table link_checks (
    url        text primary key,
    status     int,
    error      text,
    checked_at timestamptz not null default now()
);

-- The newest stable release of each crate a published code block pins, from crates.io.
create table crate_versions (
    name       text primary key,
    latest     text not null,
    checked_at timestamptz not null default now()
);
