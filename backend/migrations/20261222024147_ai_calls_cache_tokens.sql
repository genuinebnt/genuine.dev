-- Additive only: see docs/DEPLOY.md.
alter table ai_calls
    add column cache_read_tokens bigint not null default 0,
    add column cache_write_tokens bigint not null default 0;
