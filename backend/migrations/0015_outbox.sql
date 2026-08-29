-- Transactional outbox for email.
--
-- Both mail paths were dual writes: commit the row, then hand the message to
-- SMTP, with nothing owning the gap between. A confirmation email lost to a
-- refused connection left a subscriber stuck 'pending' with no retry and no
-- record that anything was ever owed to them.
--
-- The intent to send is now written in the same transaction as the row that
-- caused it, so either both land or neither does. A poller delivers after the
-- commit. That makes delivery at-least-once: a crash between sending and
-- marking published redelivers, which for email is a duplicate rather than a
-- silent loss — the safer failure of the two.
create table outbox (
    id              uuid primary key,
    -- The row this send is about (subscriber id, post id). Not a foreign key:
    -- the outbox outlives what it references, and a deleted subscriber should
    -- not take an unsent unsubscribe confirmation down with it.
    aggregate_id    uuid not null,
    event_type      text not null,
    payload         jsonb not null,
    -- Bumped when a row is claimed, not when it succeeds, so a worker that
    -- dies mid-send still counts the attempt and cannot spin forever.
    attempts        int not null default 0,
    last_error      text,
    next_attempt_at timestamptz not null default now(),
    published_at    timestamptz,
    created_at      timestamptz not null default now()
);

-- The poller reads only unpublished rows that are due, so the index covers
-- exactly that and stays small no matter how much delivered history builds up.
create index outbox_due on outbox (next_attempt_at) where published_at is null;
