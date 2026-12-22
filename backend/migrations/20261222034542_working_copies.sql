-- Additive only: see docs/DEPLOY.md.
--
-- A working copy is the owner's pending edit of a post that is already live (docs/AGENT-PLAN.md §39). The live row is not
-- touched until "Publish changes"; the copy autosaves on its own so a live post is no longer one tab away from losing work.
-- One row per document. A copy that is discarded or published is not deleted: `closed_at` and `closed_how` mark it, and the
-- next edit of the same post starts the row again, so the last pending text is always still here.
create table document_working_copies (
    document_id   uuid primary key references documents (id) on delete cascade,
    -- The live document's version (`DocumentVersion`) this copy was started from: publishing refuses when the live post moved on.
    base_version  text not null,
    title         text not null,
    summary       text not null default '',
    body_markdown text not null,
    cover_image   text,
    metadata      jsonb not null default '{}'::jsonb,
    -- Who wrote it last: owner (autosave from the editor) or agent (a run prepared it).
    source        text not null default 'owner' check (source in ('owner', 'agent')),
    run_id        uuid,
    updated_at    timestamptz not null default now(),
    closed_at     timestamptz,
    closed_how    text check (closed_how in ('published', 'discarded'))
);
