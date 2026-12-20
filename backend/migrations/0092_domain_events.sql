-- The outbox for things other parts of the app react to (docs/AGENT-PLAN.md §39, §62 C4). A fact is appended in the
-- same transaction as the change that caused it; each consumer reads from its own cursor, at least once. Additive: two
-- new tables. The first writer is the assistant's run index (`agent.run_*`); the document events of §39 come later.
create table domain_events (
    id           bigint generated always as identity primary key,
    at           timestamptz not null default now(),
    -- Dotted and lower case, the part before the first dot names the subsystem: `agent.run_finished`.
    kind         text        not null,
    -- The thing the event is about (a run id); null for an event about nothing in particular.
    aggregate_id uuid,
    payload      jsonb       not null default '{}'::jsonb
);

create index domain_events_by_kind on domain_events (kind, id);

-- An event is a fact: nothing edits it. Deleting is allowed because the consumers' trimming job removes events every
-- consumer has read and that are older than the keep time.
create function domain_events_are_not_edited() returns trigger as $$
begin
    raise exception 'domain_events rows are never edited';
end;
$$ language plpgsql;

create trigger domain_events_no_update
    before update on domain_events
    for each row execute function domain_events_are_not_edited();

-- How far each consumer has read. A consumer that does not exist yet starts from the beginning of the table.
create table event_cursors (
    consumer   text        primary key,
    last_id    bigint      not null default 0,
    updated_at timestamptz not null default now()
);
