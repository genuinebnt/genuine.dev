# Tag cleanup routes write the journal row in their own transaction

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
`tags.merge` and `tags.remove` called the cleanup route and then wrote their journal row with `journal::record` (retried, ADR-168). A cleanup can touch many documents, so a lost row would leave a change nobody can take back.

## Decision
- `/admin/tags/apply` and `/admin/tags/restore` take a journal note; `PgTagRepository::rewrite` and `restore` write it with `commit_noted` in the cleanup's transaction.
- The repository fills the note's before and after with the tag data it really changed, as series parts do (ADR 2026-12-21-series-journal-in-transaction).
- Undo goes through `take_back`; the restore route claims the row in the same transaction.

## Why
Only the write knows which other tags it re-spelled and which aliases it moved, so the row must be built from the write's own result. Rejected: the tool building the row from the route's answer (the gap that this removes).
