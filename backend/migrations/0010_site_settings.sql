-- Site-wide settings, keyed by name with a JSON payload.
--
-- The theme lived in the admin's own localStorage, so the "site default" only ever
-- applied to the browser that set it — visitors saw the built-in default. Settings
-- belong on the server so they reach everyone, and so Postgres stays the source of
-- truth for anything the owner configures.

create table site_settings (
    key        text        primary key,
    value      jsonb       not null,
    updated_at timestamptz not null default now()
);
