-- Notifications the owner routed to the weekly digest (Settings → Notifications): held here until the Monday mail
-- gathers them, then cleared. The tray item exists either way.
alter table notifications add column digest_pending boolean not null default false;
create index notifications_digest_idx on notifications (created_at) where digest_pending;
