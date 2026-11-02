-- Library saved views: a named filter (search text, status chip, sort) the owner re-applies with one click.
-- They lived in the browser's localStorage, so they were lost with the browser and differed per device.
create table library_saved_views (
    user_id    uuid        not null references users (id) on delete cascade,
    name       text        not null,
    status     text        not null check (status in ('all', 'draft', 'scheduled', 'published')),
    query      text        not null default '',
    sort       text        not null check (sort in ('updated', 'published', 'views', 'title')),
    saved_at   timestamptz not null default now()
);

-- One view per name per owner, ignoring case, as the Library has always treated them.
create unique index library_saved_views_name_idx on library_saved_views (user_id, lower(name));
