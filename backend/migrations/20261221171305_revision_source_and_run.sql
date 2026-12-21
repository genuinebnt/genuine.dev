-- Who or what made each revision, and which assistant run (docs/AGENT-PLAN.md §39, §15).
--
-- `source` says how the revision came to be: the owner pressing Save, the editor's autosave, a version put back from History, or
-- the assistant. `run_id` names the assistant's run, with no foreign key: runs are pruned and a revision outlives them.
-- Every revision written before this had an owner or the assistant behind it (`author`), so that is what the backfill says.
alter table document_revisions
    add column source text not null default 'owner' check (source in ('owner', 'autosave', 'restore', 'agent')),
    add column run_id uuid;

update document_revisions set source = 'agent' where author = 'assistant';

create index document_revisions_run_idx on document_revisions (run_id) where run_id is not null;

-- The revision a journaled change created, so a change can be traced to the exact version that holds it. Not a foreign key:
-- pruning may drop an old revision and the journal row stays.
alter table action_journal add column revision_id uuid;
