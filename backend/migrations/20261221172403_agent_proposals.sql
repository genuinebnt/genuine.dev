-- Changes the assistant proposes and the owner answers later (docs/AGENT-PLAN.md §7, §21).
--
-- A conversation asks for an Allow card and waits. A background routine or an outside client (Claude Desktop through MCP)
-- cannot wait, so it leaves a proposal here and the owner answers from the inbox. Nothing in this table changes a document:
-- accepting one makes the same save the chat's card makes and records the revision it created.
create table agent_proposals (
    id                  uuid primary key,
    -- The assistant run that proposed it; null for an outside client.
    run_id              uuid,
    source              text not null check (source in ('chat', 'background', 'mcp')),
    kind                text not null check (kind in ('replace_text')),
    -- The document it is about.
    slug                text not null,
    -- What to change, in the kind's own terms (replace_text: quote, replacement, and why in one line).
    payload             jsonb not null,
    -- The newest revision of the document when it was proposed, to say what it was written against.
    base_revision_id    uuid,
    state               text not null default 'pending' check (state in ('pending', 'accepted', 'rejected', 'stale')),
    -- Why it went stale or could not be applied, in words for the owner.
    reason              text,
    -- What accepting it made: the journal row (so Undo works) and the revision the save created. No foreign keys: both outlive pruning.
    journal_id          uuid,
    applied_revision_id uuid,
    created_at          timestamptz not null default now(),
    decided_at          timestamptz
);

create index agent_proposals_pending_idx on agent_proposals (created_at desc) where state = 'pending';
create index agent_proposals_slug_idx on agent_proposals (slug, created_at desc);
