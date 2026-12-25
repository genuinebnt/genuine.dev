-- What the owner made of the light model's work, one row per answer they kept, turned down or rated (ADR
-- 2026-12-25-light-model-for-small-work). A kind of job it is turned down for too often goes to the model of the owner's work.
-- Holds no words of anyone: a kind of job, a model's name and a yes or no. Additive only.
create table ai_job_votes (
    id         bigint generated always as identity primary key,
    job        text        not null check (char_length(job) between 1 and 40),
    model      text        not null,
    good       boolean     not null,
    -- The assistant's run it was, which has one vote; null for what was asked in the editor. No foreign key: it outlives the log.
    run_id     uuid unique,
    created_at timestamptz not null default now()
);

create index ai_job_votes_recent on ai_job_votes (model, job, created_at desc);
