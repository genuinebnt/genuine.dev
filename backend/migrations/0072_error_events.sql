-- Errors the site itself hit, grouped by fingerprint: server 5xx responses, panics and
-- errors the browser reported. No IP, cookie, user agent or query string is ever stored;
-- `sample` holds only what the reporter judged useful (route, method, status, top stack frame).
create table error_events (
    fingerprint text primary key,
    source      text not null,
    place       text not null,
    message     text not null,
    count       bigint not null default 1,
    first_seen  timestamptz not null default now(),
    last_seen   timestamptz not null default now(),
    sample      jsonb not null default '{}'
);

create index error_events_last_seen_idx on error_events (last_seen desc);
