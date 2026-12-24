# Every change of the assistant writes its journal row in its own transaction

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: 168 for changes to the database

## Context
Documents, series, tags, settings and others already wrote the row with the change. Media, the Trash, the guestbook, saved views,
sample content, reopened review links, restored revisions and memories still saved first and then called `journal::record` with retries,
so a crash between the two left a change nobody could take back.

## Decision
- Their routes take the journal note as the others do (`api::journal_note`), and their repositories end with `commit_noted`.
- The before and after are filled in by the write itself where only it knows them (the file name a stored image got, what hiding the
  sample changed).
- Undo of these claims its row in the same transaction as what it puts back. The path that reversed first and recorded after is deleted.
- Test mail, backup and GitHub sync keep `journal::record`: what they do happens outside the database.

## Why
One way to write a row means a new tool cannot pick the weaker one. Storing an image's file before the transaction was kept as it is: a
file nobody refers to is harmless and the cleanup removes it, while a row without its file is not.
