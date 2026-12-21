-- The owner's public reply under a guestbook note (board 31, M252). Empty until the owner writes one.
alter table guestbook_notes
    add column reply      text,
    add column replied_at timestamptz;
