# A revision records its source and run; the version before an assistant run is pinned

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Revisions said only "you" or "assistant" (migration 0089). "What did the assistant change", Undo of a whole run and the trace need to know how each version came to be and which run made it, and a long session of assistant edits could push the version it started from out of the 50 revisions history keeps.

## Decision
- `document_revisions.source` is `owner`, `autosave`, `restore` or `agent`, and `run_id` names the run. `author` stays (History shows it); an agent save sets both.
- The server decides `agent` from the `x-assistant-run` header. A client may claim `autosave` or `restore` for its own save and nothing else.
- The first revision a run writes for a document pins the one before it, in the same repository call that inserts.
- `insert` returns the revision's id so the journal row of the same save can name it (`action_journal.revision_id`, no foreign key because revisions are pruned).

## Why
Provenance on the revision is the only place that survives the run's own pruning and cannot disagree with the text. Rejected: reading it from the audit log's detail (a second place, free text); pinning every revision an agent writes (history would stop pruning); a foreign key from the journal (a pruned revision would block or erase the row). The cost is one pinned revision per document per run, never released.
