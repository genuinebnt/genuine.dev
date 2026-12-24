-- How much the assistant may do by itself, one kind of change at a time (docs/AGENT-PLAN.md §59, §67 M286).
-- A row is kept only for a choice other than "Ask me", which is what a change with no row does.
-- Additive: one new table and one empty column on two tables.

create table agent_dials (
    owner_id    uuid        not null,
    tool        text        not null,
    dial        text        not null check (dial in ('suggest', 'do')),
    -- What the tool looked like when it was chosen; a tool that has changed since asks again.
    fingerprint text        not null,
    set_at      timestamptz not null default now(),
    primary key (owner_id, tool)
);

-- What was chosen when the run began. Its log is replayed under those rules after a restart and by a saved test.
alter table agent_runs add column standing jsonb;
alter table agent_run_tests add column standing jsonb;
