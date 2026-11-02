-- Lets the seed bring a stale seed document up to date without touching one the owner edited (ADR-072).
--
-- `content_sha` is the hash of the body the seed last wrote for a `document:<slug>` item. A document whose body
-- still hashes to it has not been edited since, so a newer seed body can replace it; any other body is the owner's
-- and is left alone. Rows seeded before this column exist keep a null hash and are decided by the document's
-- revision history instead (every editor save snapshots one).
alter table seeded_items add column content_sha text;
