-- The owner's note on the next newsletter digest: a subject and a few lines that go out once, with the next
-- digest, and are then marked sent. One row, because there is only ever one "next digest"; `only_row` keeps it so.
create table digest_note (
    only_row   boolean primary key default true check (only_row),
    subject    text not null default '',
    intro      text not null default '',
    -- Set in the transaction that queues the digest carrying this note; saving new text clears it again.
    sent_at    timestamptz,
    updated_at timestamptz not null default now()
);
