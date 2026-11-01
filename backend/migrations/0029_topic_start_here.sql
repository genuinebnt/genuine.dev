-- The posts a topic page lists under "Start here", in reading order, picked in
-- Settings → Topics. Empty means the page falls back to the topic's earliest posts.
alter table topics add column start_here text[] not null default '{}';
