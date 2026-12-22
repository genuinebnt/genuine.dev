-- Files the owner hands the assistant (pictures, PDFs, text and code). They are private: read by the model during a run,
-- shown to the owner in the conversation, and never served from /uploads.
create table agent_files (
    id uuid primary key,
    name text not null,
    media_type text not null,
    content bytea not null,
    created_at timestamptz not null default now()
);

-- Which messages a file went with. One file can go with several: asking again sends the same files.
create table agent_turn_files (
    run_id uuid not null references agent_thread_turns (run_id) on delete cascade,
    file_id uuid not null references agent_files (id) on delete cascade,
    position smallint not null,
    primary key (run_id, file_id)
);

create index agent_turn_files_file on agent_turn_files (file_id);
