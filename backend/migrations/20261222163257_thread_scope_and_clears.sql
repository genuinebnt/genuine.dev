-- Conversations know what they are about, and clearing one is a choice of parts that can be taken back for 30 days
-- (docs/AGENT-PLAN.md §54, Sessions). Additive: two nullable columns and one new table.

-- The post or series the conversation was started over, by slug; both null for one about the site. The same two scopes a
-- memory has (migration 0083), so a later turn asked with nothing open still recalls that post's notes.
alter table agent_threads
    add column about_scope text check (about_scope in ('series', 'document')),
    add column about_ref text,
    add constraint agent_threads_about_pairs check ((about_scope is null) = (about_ref is null));

-- One clearing of a conversation: what it set aside, so Undo can put it back, and what the daily job deletes for good after
-- 30 days. Messages are not here: they go with the conversation (agent_threads.deleted_at).
create table agent_thread_clears (
    id uuid primary key,
    thread_id uuid not null references agent_threads (id) on delete cascade,
    -- The conversation's working memory (its running summary), moved here.
    summary text,
    summary_through timestamptz,
    -- The runs whose traces and index rows go after 30 days; empty when the owner kept them.
    runs uuid[] not null default '{}',
    -- The notes learned there that this clearing moved to the Trash.
    memories uuid[] not null default '{}',
    cleared_at timestamptz not null default now()
);

create index agent_thread_clears_thread on agent_thread_clears (thread_id);
create index agent_thread_clears_due on agent_thread_clears (cleared_at);
