-- Public GitHub mirror of published posts (ADR-100): sync history and the Discussion linked to each post.
create table github_publish_runs (
    id            uuid primary key,
    started_at    timestamptz not null default now(),
    finished_at   timestamptz,
    trigger       text        not null,
    ok            boolean     not null,
    error         text,
    commit_sha    text,
    commit_url    text,
    files_changed integer     not null default 0
);

create index github_publish_runs_started_idx on github_publish_runs (started_at desc);

-- No foreign key on purpose: unpublishing or deleting a post keeps its Discussion, so
-- publishing it again links to the same thread instead of opening a second one.
create table github_post_discussions (
    slug           text primary key,
    discussion_url text        not null,
    created_at     timestamptz not null default now()
);
