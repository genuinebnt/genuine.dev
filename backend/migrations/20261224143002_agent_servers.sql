-- Tool servers (MCP) the owner connected from Settings, or the assistant suggested. One with no tools chosen is a suggestion:
-- the assistant has nothing of it. `token` is sealed (infra/secret_box.rs); `tools` is what the owner saw and chose, word for word.
create table agent_servers (
    id uuid primary key,
    name text not null unique,
    title text not null,
    url text not null unique,
    note text not null default '',
    token text,
    token_hint text,
    tools jsonb not null default '[]',
    version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
