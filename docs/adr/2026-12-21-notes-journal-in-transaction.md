# Change-note routes write the journal row in their own transaction

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
`docs.add_change_note` called the add route and then wrote its row with `journal_change`, a separate write that could fail after the note was public.

## Decision
- The add route takes an optional caller-chosen note `id` and a journal note; `PgDocumentChanges::add` and `remove` write the row with `commit_noted` in the note's transaction.
- The tool predicts the row's `after` (the note, the post, today's date); Undo does not compare it, and Redo ignores the date, so a clock skew at midnight changes nothing.
- A note added again by Redo is a new note with a new, caller-chosen id (it is re-dated and relinked to revisions, as before), reported to the journal as the `target`.

## Why
Same pattern as records (ADR-211). Rejected: Redo through `/changes/restore` (it would keep the old date and drop the revision link, a change in behaviour).
