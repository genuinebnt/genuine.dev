-- Why a link check came out as it did, so "the page is gone" (a 404) and "the server never
-- answered" (a timeout) read differently: reached, timeout, refused, skipped or unreachable.
-- Null on rows written before this column; those are read from `status` alone.
alter table link_checks add column outcome text;
