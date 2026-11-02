-- The calendar's ideas lane: unscheduled idea cards with an optional topic and target date.
-- Promoting an idea creates a draft and records its slug; the idea row is kept.
create table content_ideas (
    id            uuid primary key,
    title         text not null,
    topic         text,
    target_date   date,
    note          text not null default '',
    promoted_slug text,
    created_at    timestamptz not null default now()
);

create index content_ideas_open_idx on content_ideas (target_date nulls last, created_at)
    where promoted_slug is null;
