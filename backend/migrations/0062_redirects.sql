-- Permanent redirects from an old site path to its replacement. Written automatically when a
-- document is renamed (kind 'rename') and by hand in Settings (kind 'manual'); the frontend
-- answers them with a 301 before any page renders. Additive: nothing existing changes.
create table redirects (
    from_path  text primary key,
    to_path    text not null,
    kind       text not null check (kind in ('rename', 'manual')),
    created_at timestamptz not null default now(),
    check (from_path <> to_path)
);

create index redirects_to_path_idx on redirects (to_path);
