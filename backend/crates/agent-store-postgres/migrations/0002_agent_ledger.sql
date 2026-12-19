-- The agent harness's side-effect ledger (docs/AGENT-PLAN.md §22). Additive: one new table.
-- A row is the intent to run a call with an effect; `outcome` stays null until the call has finished, so a row with
-- no outcome after a crash is "in doubt" and is never run again by the harness.

create table agent_ledger (
    key text primary key,
    outcome jsonb,
    created_at timestamptz not null default now(),
    finished_at timestamptz
);
