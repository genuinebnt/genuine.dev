-- The earlier answer a message replies to, and the words of it that are meant (none for all of it). No foreign key: a turn may be
-- cleared while the message that quoted it stays, and the quote still says what was meant.
-- Additive: two nullable columns.

alter table agent_thread_turns
    add column reply_to uuid,
    add column reply_quote text;
