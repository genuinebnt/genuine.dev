-- Persistent AI chat history (Cmd+K AI hub). Single-owner admin, so no
-- per-user scoping — one flat list of conversations.

create table ai_conversations (
    id         uuid primary key,
    title      text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table ai_messages (
    id              uuid primary key,
    conversation_id uuid not null references ai_conversations(id) on delete cascade,
    role            text not null,
    content         text not null,
    created_at      timestamptz not null default now()
);

create index ai_conversations_updated_idx on ai_conversations (updated_at desc);
create index ai_messages_conversation_idx on ai_messages (conversation_id, created_at);
