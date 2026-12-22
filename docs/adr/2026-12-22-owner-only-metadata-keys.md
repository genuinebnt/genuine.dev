# Some metadata keys are the author's own, and public answers never carry them

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The Outline keeps a promise for the post and a purpose for each section (`EditorRoom.dc.html` section 4). They are notes to the author. A document's `metadata` is sent whole with the public post, so a key put there is readable by anyone.

## Decision
`metadata.promise` and `metadata.purposes` hold them, and `domain/metadata_registry.rs` lists both under `OWNER_ONLY`. `for_readers` removes those keys, and every public answer that carries a document's metadata goes through it (the post and search). The owner's routes return them.

In the editor a purpose is an attribute of its heading, not a list beside the document: a move, a rename, a cut and an undo carry it with no code of their own. `lib/editor/purposes.ts` is the only place that turns the attributes into the stored list and back. The Markdown never holds a purpose, so an export, a copy or a published body cannot leak one.

## Why
Metadata already follows a document through versions, backup and the working copy, so a table would add a second thing to keep in step for a few short strings. Rejected: a comment in the Markdown (readers would find it in the source, and every renderer would have to drop it) and a list keyed by heading text alone (a rename would lose the line).
