-- When the owner was told a link is about to close; null until then, so the reminder
-- goes out once per link.
alter table review_links add column expiry_reminded_at timestamptz;
