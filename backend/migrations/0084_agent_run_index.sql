-- The run index (docs/AGENT-PLAN.md §62 A2, B3): who a run is for and how it stands, so a restart can find the runs it must
-- carry on. Additive: new nullable or defaulted columns on agent_runs only; the run log itself is unchanged.

alter table agent_runs
    add column audience text,
    add column owner_id uuid,
    add column state text not null default 'running'
        check (state in ('running', 'finished', 'failed', 'stopped', 'interrupted')),
    add column ended_at timestamptz,
    -- How often a restart has picked the run up; it is also the claim's fencing token, so two processes starting at once
    -- cannot both carry on one run.
    add column resumes integer not null default 0;

-- Rows from before this migration have no audience and are left alone by the resume pass.
create index agent_runs_unfinished on agent_runs (created_at) where state = 'running';
