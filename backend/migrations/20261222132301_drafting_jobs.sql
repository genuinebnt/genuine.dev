-- A drafting job: one idea planned into parts and sections, then written a section at a time by the server, so it survives a
-- reload, a restart and a provider's rate limit. A job that is over stays as its record; only the rows of a plan that was
-- reworked before anything was written from it are replaced.
create table if not exists drafting_jobs (
    id uuid primary key,
    owner_id uuid not null,
    brief jsonb not null,
    plan jsonb not null,
    state text not null default 'planned' check (state in ('planned', 'writing', 'paused', 'stopped', 'done')),
    pause_reason text,
    -- When a pause that ends by itself does.
    resume_at timestamptz,
    -- How many parts to write before stopping to ask; null writes them all.
    stop_after integer,
    -- Changes asked for while it runs; they shape the sections not yet written.
    guidance text[] not null default '{}',
    -- Waits since the last section that was written, which the next wait grows with.
    waits integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    started_at timestamptz,
    finished_at timestamptz
);

-- The draft each part is written into, made when its first section is.
create table if not exists drafting_parts (
    job_id uuid not null references drafting_jobs (id) on delete cascade,
    part integer not null,
    slug text,
    primary key (job_id, part)
);

create table if not exists drafting_sections (
    job_id uuid not null references drafting_jobs (id) on delete cascade,
    part integer not null,
    position integer not null,
    state text not null default 'waiting' check (state in ('waiting', 'writing', 'done', 'failed')),
    words integer not null default 0,
    -- Why it failed, or what was left for the owner to check.
    note text,
    primary key (job_id, part, position)
);

create index if not exists drafting_jobs_by_state on drafting_jobs (state, created_at);
