-- Periods when the site did not answer. The uptime probe opens one after two failed checks in a row and closes it
-- on the next success; `automatic` marks those so a hand-written one can be told apart.
create table incidents (
    id          uuid primary key,
    started_at  timestamptz not null,
    ended_at    timestamptz,
    title       text not null,
    body        text not null default '',
    automatic   boolean not null default true
);

create index incidents_started_idx on incidents (started_at desc);
