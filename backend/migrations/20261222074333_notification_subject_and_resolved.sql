-- What a notification is about, so the bell can quote and act on it: the held comment or the guestbook note. And when the
-- thing it warned about was dealt with somewhere else (approved on its own page, the next deploy went through), so it
-- leaves "Needs you" without anyone dismissing it.
alter table notifications add column subject_id uuid;
alter table notifications add column resolved_at timestamptz;
