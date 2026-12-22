-- Which GitHub Discussion holds each post's comments. A post can have one per repository, so
-- choosing another repository later starts fresh threads and keeps the old links.
create table comment_threads (
    document_id uuid not null references documents (id) on delete cascade,
    repo        text not null,
    node_id     text not null,
    url         text not null,
    created_at  timestamptz not null default now(),
    primary key (document_id, repo)
);
