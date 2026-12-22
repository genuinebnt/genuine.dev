# The Trash keeps snapshots

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: ADR 122 (the assistant's own shelf for removed uploads; the shelf stays, the Trash owns it)

## Context
The owner's Delete was final and took a post's versions, comments and review links with it. The Trash must bring all of
that back for 30 days, while readers, search, feeds, counts and the assistant see the thing as gone at once.

## Decision
Deleting copies every row the deletion takes into one `trash` row (`snapshot`, JSON by table) in the same transaction,
then deletes as before. Restoring inserts those rows again under their old ids. `infra::trash::WITH_A_DOCUMENT` names the
tables; a test compares it with the database's own `on delete cascade` graph, so a new child table cannot be forgotten.
An image's files wait on the storage shelf. A daily job erases what is past 30 days. A comment's reply-alert address in
a snapshot is erased when its reader unsubscribes.

From the Trash a post comes back as a draft at a free address. Undo right after deleting puts it back exactly as it was,
without a publish event, so nobody is mailed.

## Why
A `deleted_at` column would need a filter in every query that reads documents, comments or media (well over a hundred),
and one missed filter shows a deleted post to readers. With a snapshot, nothing else has to know. The cost is that a
column dropped later cannot be put back into, and one added later takes its default; both are fine for a 30-day window.
