-- A deleted conversation is hidden at once and can be brought back (Undo, or the Deleted tab) until the daily trim removes it
-- after 30 days. Additive: one nullable column.
alter table agent_threads add column deleted_at timestamptz;
