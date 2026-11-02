-- One row per production deploy, posted by deploy/deploy.sh through the ops endpoint.
-- ok = false with rolled_back = true means the new release failed and the previous one is serving again.
create table deploys (
    id           uuid primary key,
    sha          text not null,
    started_at   timestamptz not null,
    finished_at  timestamptz not null,
    ok           boolean not null,
    rolled_back  boolean not null default false
);

create index deploys_started_idx on deploys (started_at desc);
