-- "Remind me tomorrow" in the bell: an unread notification stays out of the list until this time.
alter table notifications add column snoozed_until timestamptz;
