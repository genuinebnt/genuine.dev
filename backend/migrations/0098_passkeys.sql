-- The owner's passkeys (board 31, M256 with M207): public keys only, so a leaked table signs nobody in.
create table passkeys (
    id            uuid primary key,
    user_id       uuid        not null references users (id) on delete cascade,
    credential_id bytea       not null unique,
    -- SEC1 uncompressed P-256 point, the form the verifier takes.
    public_key    bytea       not null,
    sign_count    bigint      not null default 0,
    name          text        not null,
    created_at    timestamptz not null default now(),
    last_used_at  timestamptz
);
create index passkeys_user_idx on passkeys (user_id, created_at);
