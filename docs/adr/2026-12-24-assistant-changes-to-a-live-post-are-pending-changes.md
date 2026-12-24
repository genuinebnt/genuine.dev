# The assistant's changes to a live post go into its pending changes

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: ADR 202 (staging), the consequences section of ADR 2026-12-22-working-copies-for-live-posts, and the staged-edit rule of ADR 2026-12-22-editor-one-proposal-store

## Context
An accepted change to a live post was staged: kept in `agent_staged_edits`, shown as a card the next time the editor opened, and accepted a second time there. The owner answered every change twice, could not take one back from the assistant's list, and the assistant could not build on its own change, because it still read the live text. Since 2026-12-22 a live post has a place for unpublished edits, its working copy, which the assistant had no way to write to.

## Decision
An accepted change to a live or scheduled post is written to its working copy. The write goes through the same route the editor autosaves to, carries the version of the pending changes it was made on, and is journaled in the same transaction, so Undo, Undo run and the list of changes work as they do for a draft. The assistant reads the post with its pending changes laid over it. Readers, search and retrieval see only the live row, and only the owner publishes.

An editor that has the post open watches the pending changes as it watches the post (`useServerWatch`): with nothing typed the assistant's change is taken in, with typing in another place the two are merged, and where both changed the same words the banner asks.

`agent_staged_edits`, its routes and its cards are gone from the code. The table keeps its rows; a migration moved the ones that were still waiting into the pending changes.

## Why
One place holds what is not published yet, so nothing has to be reconciled between two. Rejected: a second working copy for the assistant, to be merged on publish (two pending versions of a post, and a merge the owner has to understand); publishing on accept (the owner decided on 2026-12-17 that only their own press changes what readers see).
