# Routes that make drafts write the assistant's journal row in their own transaction

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Copying a post, drafting an idea and starting a series from a template each made drafts and then wrote their row with `journal_change`. The row has to say which drafts were made (Undo removes only those, and only while untouched), and only the save knows their slugs and fields.

## Decision
- A save's journal row may be described from the document it builds: `SaveDocument::noting_built` and `DuplicateDocument::noting_built` take a function from the built document to the `ChangeNote` (`NoteSource::Built`); the routes pass `drafts_pack::noting_made`.
- A removal can carry a row too (`ContentRepository::delete_noted`); Undo's last removal carries the note, so the row is claimed once everything the change made is gone.
- A template series is several writes (the series, then each draft). The note rides with the last draft: a row that cannot be written fails that save and the existing clean-up removes everything made so far. Making the series and its drafts one database transaction is not done: each draft goes through the save use case, which renders, indexes and snapshots revisions.
- `ideas.make_draft` also marks the idea as promoted after the save, as before; a failure there now leaves a draft that has its row (Undo works) rather than one with none.

## Why
Same pattern as the other tools. Rejected: building the row in the tool by reading the made drafts back (the gap this removes), and a single transaction across the save use case (it would split the use case's render and index steps from its write).
