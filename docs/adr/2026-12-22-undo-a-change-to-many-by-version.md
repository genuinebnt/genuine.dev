# One change to many documents is undone from each document's own history

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
Bulk edit and Find and replace change dozens of documents with one press, live posts included. The owner approved both with "every changed
post keeps a version from before, and Undo puts all of them back together". A save of the editor's kind would also have rewritten a post's
series place, its status and its dates from whatever the request carried.

## Decision
- `SaveDocument::revise(before, words, targets)` changes only a document's words and metadata (`Words`). Series, status, address and dates
  stay as stored. It saves a version of the document as it was first, and answers with that version's id.
- Every such route answers `{changed: [{slug, version, before}], skipped: [{slug, title, reason}]}`. Undo is
  `POST /admin/edit-many/undo` with that list: each document goes back to the version `before`, but only while it still is at `version`.
  One edited since keeps the edit and is named to the owner.
- The documents are saved one after the other, not in one transaction. A document changed since the search is skipped, never overwritten.
- The assistant has no tool for either route. For the same change in many posts it leaves one suggestion per line in the inbox
  (`docs.propose_replace_everywhere`), which the owner accepts one by one.

## Why
The history already holds what Undo needs, survives a reload and shows in the editor, so no table of batches is kept. One transaction over
fifty renders would hold locks for seconds and fail them all for one conflict. Rejected: keeping the old text in the browser for Undo (lost
on reload, and it would write over an edit made on another device).
