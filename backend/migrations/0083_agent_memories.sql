-- What the assistant has been asked to keep in mind (docs/AGENT-PLAN.md §5, §54). Additive: a new table only.
-- A memory is written only after the owner pressed Allow on the assistant's proposal (or typed it by hand), so `state`
-- starts as 'approved'; 'proposed' and 'rejected' are for approval from an inbox later. Only approved, un-trashed memories are
-- ever recalled. Trash keeps a row for 30 days so a mistake can be undone; a purge job is not built yet.

create table agent_memories (
    id uuid primary key,
    body text not null check (char_length(body) between 1 and 500),
    scope text not null default 'global' check (scope in ('global', 'series', 'document')),
    -- The series name or document slug a non-global memory belongs to.
    scope_ref text check ((scope = 'global') = (scope_ref is null)),
    state text not null default 'approved' check (state in ('proposed', 'approved', 'rejected')),
    -- Shown to the assistant on every run, whatever the question.
    always boolean not null default false,
    source_run uuid,
    uses integer not null default 0,
    last_used_at timestamptz,
    trashed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index agent_memories_listing on agent_memories (trashed_at, always desc, updated_at desc);
