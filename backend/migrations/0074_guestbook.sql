-- The guestbook (Community board): short public notes from readers. A note stays hidden until the
-- owner approves it; the email is optional, kept only so the owner can reply, and never served.
create table guestbook_notes (
    id          uuid primary key,
    name        text        not null,
    email       text,
    body        text        not null,
    approved_at timestamptz,
    created_at  timestamptz not null default now()
);

create index guestbook_notes_created_idx on guestbook_notes (created_at desc);
