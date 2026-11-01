-- Following one series (Series board: "Follow series", a planned part's "Notify me").
-- A follower gets an email for each new part of the series they follow and nothing else,
-- so a subscriber now says whether they take every post. Everyone already on the list
-- subscribed to every post, hence the default.
alter table subscribers
    add column all_posts boolean not null default true;

create table subscriber_series (
    subscriber_id uuid        not null references subscribers (id) on delete cascade,
    series_id     uuid        not null references series (id) on delete cascade,
    created_at    timestamptz not null default now(),
    primary key (subscriber_id, series_id)
);

-- Publishing a part looks followers up by series.
create index subscriber_series_by_series on subscriber_series (series_id);
