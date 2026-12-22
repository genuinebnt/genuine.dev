-- Additive only: see docs/DEPLOY.md.
alter table agent_threads
    add column summary text,
    add column summary_through timestamptz;
