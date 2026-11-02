-- Append-only record of who changed what on the site (ADR-090). Written by a middleware around
-- every successful admin change and every sign-in attempt; there is no API to edit or remove a
-- row, and the trigger below makes the database refuse it too.
create table audit_events (
    id          uuid primary key,
    at          timestamptz not null default now(),
    actor       text not null,
    action      text not null,
    target      text not null,
    detail      jsonb not null default '{}'::jsonb,
    ip_hash     text not null
);

create index audit_events_at_idx on audit_events (at desc);
create index audit_events_action_idx on audit_events (action, at desc);

create function audit_events_are_append_only() returns trigger as $$
begin
    raise exception 'audit_events is append-only';
end;
$$ language plpgsql;

create trigger audit_events_no_update
    before update or delete on audit_events
    for each row execute function audit_events_are_append_only();
