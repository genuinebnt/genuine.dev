-- Which waiting change a journaled change came from: the call's id in its run, or `proposal:<id>` for one from the inbox.
-- The owner accepts several at once and can take any one of them back, so each has to be found again by its own name.
-- Null on older rows, on undos, and on changes no card asked for.
alter table action_journal add column call_id text;
