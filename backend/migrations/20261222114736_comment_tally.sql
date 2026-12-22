-- When a comment was posted, one row each and nothing else about it. Comments live on GitHub, and the events that
-- announce them are trimmed after a month, so this is what analytics and the workflow check count over longer windows.
-- The readers' comments from the site's own comment system are carried over, so past windows keep their numbers.
create table comment_tally (
    id        bigint generated always as identity primary key,
    posted_at timestamptz not null default now()
);

create index comment_tally_by_time on comment_tally (posted_at);

insert into comment_tally (posted_at) select created_at from comments where not is_demo order by created_at;
