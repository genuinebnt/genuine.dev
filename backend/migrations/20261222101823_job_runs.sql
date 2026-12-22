-- The last run of each background job that runs less than hourly, so Analytics → Server can say when it ran after a deploy
-- restarts the server, and a daily job keeps its hour instead of starting over. One row per job.
create table job_runs (
    key text primary key,
    started_at timestamptz not null,
    took_ms bigint not null,
    note text not null,
    error text
);
