-- How much the owner let a chat turn do (Ask, Edit, Auto, Interview), so a run carried on after a restart is held to the
-- same rules it began with. Null for runs that are not chat turns and for those started before this column.
alter table agent_runs add column mode text;
