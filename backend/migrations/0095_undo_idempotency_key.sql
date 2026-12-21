-- An Undo or Redo of an assistant change can carry the caller's idempotency key (docs/AGENT-PLAN.md §56, §22). The key is kept
-- on the inverse row it produced, so a retry of the same press (a lost answer, a double click) gets that row back instead of
-- a second undo or a "was already taken back" refusal. Additive: a nullable column and a partial unique index.
alter table action_journal add column undo_key text;

create unique index action_journal_undo_key on action_journal (undo_key) where undo_key is not null;
