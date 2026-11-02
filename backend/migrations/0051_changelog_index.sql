-- The public changelog pages through every note newest first (keyset on created_at, id).
create index document_changes_feed_idx on document_changes (created_at desc, id desc);
