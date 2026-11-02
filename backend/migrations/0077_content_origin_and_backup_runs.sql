-- Sample-content marker and content-backup history.
--
-- `origin` says whose a post, wiki chapter or TIL is. The built-in sample content is `seed`;
-- anything the owner writes, imports or edits is `owner`. Switching sample content off in
-- Settings removes `seed` rows only, so the marker must be durable and default to the safe
-- answer: a row nobody labelled belongs to the owner.
alter table documents add column origin text not null default 'owner'
    check (origin in ('owner', 'seed'));
alter table series add column origin text not null default 'owner'
    check (origin in ('owner', 'seed'));

-- Existing installs: a document is sample content when the seed wrote it and nobody changed it
-- since. The seed ledger records the hash of what it last wrote; with no hash on record, a
-- saved editor revision is the proof the owner touched it. Pages (Home and the like) are site
-- furniture, never sample content.
update documents d set origin = 'seed'
from seeded_items s
where s.key = 'document:' || d.slug
  and d.kind in ('post', 'wiki', 'til')
  and (
        (s.content_sha is not null
         and s.content_sha = encode(sha256(convert_to(d.body_markdown, 'UTF8')), 'hex'))
     or (s.content_sha is null
         and not exists (select 1 from document_revisions r where r.document_id = d.id))
  );

-- A seed series stays sample content only while every article in it is.
update series set origin = 'seed'
from seeded_items s
where s.key = 'series:' || series.slug
  and not exists (
        select 1 from documents d where d.series_id = series.id and d.origin = 'owner'
  );

-- One row per backup run to the owner's GitHub repository (Settings → Backup).
create table content_backup_runs (
    id            uuid        primary key default gen_random_uuid(),
    trigger       text        not null check (trigger in ('manual', 'schedule')),
    started_at    timestamptz not null default now(),
    finished_at   timestamptz,
    ok            boolean,
    files         int,
    files_changed int,
    commit_sha    text,
    commit_url    text,
    error         text
);
create index content_backup_runs_started_idx on content_backup_runs (started_at desc);
