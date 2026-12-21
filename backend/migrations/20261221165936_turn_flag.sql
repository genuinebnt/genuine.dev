-- Additive only: see docs/DEPLOY.md.
-- "This was wrong" on an assistant answer (board 30): when the owner flagged the turn, and what they said was wrong with it.
alter table agent_thread_turns add column flagged_at timestamptz;
alter table agent_thread_turns add column flag_note text not null default '';
