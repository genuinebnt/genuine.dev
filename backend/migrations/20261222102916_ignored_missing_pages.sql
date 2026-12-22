-- Addresses nobody needs a redirect for (Settings → Redirects → Missing pages → Ignore), like the odd files bots ask for.
create table ignored_missing_pages (
    path text primary key,
    ignored_at timestamptz not null default now()
);
