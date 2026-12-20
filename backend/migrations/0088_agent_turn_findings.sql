-- What a turn's tools found, kept with the turn so a follow-up in the same thread still knows it (docs/AGENT-PLAN.md §62 A7).
-- Additive: one defaulted column; turns from before it have no findings.

alter table agent_thread_turns
    add column findings jsonb not null default '[]'::jsonb;
