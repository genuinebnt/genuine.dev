-- The posts whose covers an answer offered (`docs.offer_covers`), so their cards are under it again when the conversation is
-- opened later: the steps of a run are not part of the conversation, and its log is cleared after a while.
-- Additive: one defaulted column.

alter table agent_thread_turns
    add column covers text[] not null default '{}';
