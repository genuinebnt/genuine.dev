-- "Show changes" (plan 2.2): a note remembers the revision it describes and the one it
-- changed from, so a reader can see the diff. Both are pinned: revision pruning keeps
-- only the newest autosaves and would otherwise drop them. Additive; older notes simply
-- have no revision and no diff button.
alter table document_revisions add column pinned boolean not null default false;

alter table document_changes
    add column revision_id      uuid references document_revisions (id) on delete set null,
    add column base_revision_id uuid references document_revisions (id) on delete set null;
