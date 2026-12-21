-- Comments grow replies, a hold for approval and an optional reply alert (board 31, M246 to M250).
-- Additive only: every column has a default, so the comments already stored read as before.

alter table comments
    -- The comment a reply answers; a reply to a reply is attached to the same parent, so threads are one level deep.
    add column parent_id uuid references comments (id) on delete cascade,
    -- Waiting for the owner. A held comment is invisible to readers until it is approved.
    add column held boolean not null default false,
    -- Written by the owner from the moderation screen, so readers can see who answered.
    add column by_owner boolean not null default false,
    -- Reply alert: the address, a token for the confirm and stop links, and when it was confirmed.
    add column notify_email text,
    add column notify_token uuid,
    add column notify_confirmed_at timestamptz;

create index comments_parent_idx on comments (parent_id) where parent_id is not null;
create unique index comments_notify_token_idx on comments (notify_token) where notify_token is not null;
