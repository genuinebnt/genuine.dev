-- The owner's signed-in devices (board 31, M207): one row for each sign-in, so Settings can list them and end one.
-- A token carries its row's id; ending a row refuses that token from then on.
create table sessions (
    id           uuid primary key,
    user_id      uuid        not null references users (id) on delete cascade,
    created_at   timestamptz not null default now(),
    last_seen_at timestamptz not null default now(),
    -- How it signed in: passphrase, passkey, or earlier (a token from before this table, adopted when it renewed).
    method       text        not null,
    user_agent   text        not null default '',
    -- The address rounded to its network (203.0.113.x), enough to tell places apart without keeping a full address.
    network      text        not null default '',
    revoked_at   timestamptz
);
create index sessions_user_idx on sessions (user_id, last_seen_at desc) where revoked_at is null;
