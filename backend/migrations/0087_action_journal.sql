-- What the assistant changed, with enough to take it back (docs/AGENT-PLAN.md §56).
--
-- One row per change. Undoing a change adds a row that is its inverse (`parent_id` points at the row it undoes) and marks
-- the undone row `undone`, so redo is undoing the undo and nothing is ever edited in place. The documents' own revision
-- history is unchanged; this only says which changes were the assistant's and how to reverse them.

create table action_journal (
    id          uuid primary key,
    run_id      uuid,
    actor       text not null default 'assistant',
    -- The tool that made the change, e.g. docs.replace_text, so undo knows how to reverse it.
    tool        text not null,
    target_kind text not null,
    target_id   text not null,
    -- What the target held before and after, in the tool's own terms (for a replaced passage: the words and their replacement).
    before      jsonb not null,
    after       jsonb not null,
    state       text not null default 'applied' check (state in ('applied', 'undone')),
    parent_id   uuid references action_journal (id),
    created_at  timestamptz not null default now()
);

create index action_journal_run on action_journal (run_id, created_at);
create index action_journal_target on action_journal (target_kind, target_id, created_at desc);
