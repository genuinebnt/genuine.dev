-- Access tokens for the MCP server (docs/AGENT-PLAN.md §24, §36): an outside client such as Claude Desktop reads the site and
-- leaves proposals in the owner's inbox. Only a hash of the token is kept; the token itself is shown once, when it is made.
create table mcp_tokens (
    id           uuid primary key,
    label        text not null,
    -- `read` lists and reads documents; `propose` can also leave a change in the inbox. Neither can change a document.
    scope        text not null check (scope in ('read', 'propose')),
    token_hash   text not null unique,
    created_at   timestamptz not null default now(),
    expires_at   timestamptz,
    last_used_at timestamptz,
    revoked_at   timestamptz
);
