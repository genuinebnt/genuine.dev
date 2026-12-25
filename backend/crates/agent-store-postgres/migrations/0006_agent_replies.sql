-- The earlier answer a question is about, and the words of it that are meant (none for all of it). No foreign key: the answer may be
-- removed while the question stays, and the words still say what was meant. Additive: two nullable columns.
alter table agent_thread_turns
    add column reply_to    uuid,
    add column reply_quote text;
