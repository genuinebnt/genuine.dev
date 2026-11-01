-- Draft review links (AuthorTools board): a private URL that shows one document to
-- people without an account until it expires, optionally taking comments on a
-- passage. Revoking sets `revoked_at` instead of deleting, so the comments stay.
create table review_links (
    id          uuid        primary key,
    token       text        not null unique,
    document_id uuid        not null references documents (id) on delete cascade,
    can_comment boolean     not null,
    expires_at  timestamptz not null,
    revoked_at  timestamptz,
    created_at  timestamptz not null default now()
);

create index review_links_by_document on review_links (document_id, created_at desc);

create table review_comments (
    id          uuid        primary key,
    link_id     uuid        not null references review_links (id) on delete cascade,
    -- The quoted passage the comment is about; empty for the whole draft.
    anchor      text        not null default '',
    body        text        not null,
    author_name text        not null,
    -- The owner's replies sit in the same thread as the reviewers' comments.
    from_owner  boolean     not null default false,
    resolved_at timestamptz,
    created_at  timestamptz not null default now()
);

create index review_comments_by_link on review_comments (link_id, created_at);
