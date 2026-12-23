-- How fast each opened page was for the person who opened it (Analytics → Speed). One row for each opened page: which page,
-- where its time went, and the kind of device. Nothing says who: no address, no visitor number, and no link to `page_views`,
-- whose rows do carry one.
create table page_speed (
    id bigint generated always as identity primary key,
    occurred_at timestamptz not null default now(),
    path text not null,
    -- Arriving at the site, against moving to the next page of it.
    first_page boolean not null,
    by_owner boolean not null,
    phone boolean not null,
    country text,
    -- Milliseconds; together they are the whole wait.
    connecting_ms real not null,
    network_ms real not null,
    server_ms real not null,
    database_ms real not null,
    code_ms real not null,
    drawing_ms real not null,
    -- How many requests had to wait for the one before, and how long the way there and back takes once.
    trips smallint not null,
    trip_ms real,
    -- Once it was open: the slowest answer to a press, the share of frames kept while scrolling, how far things jumped.
    press_ms real,
    frames_kept real,
    shift real,
    -- The steps in order, for the log. Emptied after 30 days.
    steps jsonb,
    is_demo boolean not null default false
);

create index page_speed_newest on page_speed (occurred_at desc);
