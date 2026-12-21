-- Edits the assistant proposed for a post that is already live (docs/AGENT-PLAN.md §21, board Agent "Inbox"). A live post is never
-- changed by the assistant: the owner presses "Stage in editor" and the edit waits here until the editor opens that post and
-- shows it as a rewrite card, which goes live only when the owner presses Save. Additive: one new table.

create table agent_staged_edits (
    id uuid primary key,
    slug text not null,
    quote text not null,
    replacement text not null,
    run_id uuid,
    created_at timestamptz not null default now()
);

create index agent_staged_edits_by_slug on agent_staged_edits (slug, created_at);
