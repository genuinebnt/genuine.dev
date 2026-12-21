-- Schemas of outside MCP tools that the owner approved after the server changed them (docs/AGENT-PLAN.md §58, board A8).
-- One row per tool: it holds only the hash the owner looked at, so a later change by the server refuses the tool again.
create table connector_approvals (
    domain        text        not null,
    connector     text        not null,
    tool          text        not null,
    schema_sha256 text        not null check (length(schema_sha256) = 64),
    approved_at   timestamptz not null default now(),
    primary key (domain, connector, tool)
);
