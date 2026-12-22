# Pending changes say what they were written on top of, and by which editor

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A live post's edits are autosaved to `document_working_copies` (plan §39). The row was written without a check, so an editor left
open on a phone replaced what a laptop had just written. Its `base_version` was the live version when the autosave landed, not the
one the text was written against, so a live post that changed in between was published over without a warning.

## Decision
- An autosave sends the live version the editor holds (`base_version`), the copy it last saw (`copy_version`) and an id the open
  editor makes for itself (`writer`, new nullable column). An open copy is written over only when it is the copy the editor saw or
  one it wrote; otherwise the answer is the same 412 `edited_elsewhere` a save of the post gets, and the same banner settles it.
- The editor asks for the copy again just before it publishes, because publishing closes whatever copy is open.
- Saves of the post and of its copy go through one queue in the editor (`useSaveQueue`), so neither lands after the other.
- A copy that cannot be read is an error, never "there is none".

## Why
The version alone would refuse an editor's own next autosave whenever the answer to the last one was lost on a bad connection, and
blame another device for it; the writer id tells the two apart. Rejected: merging the two texts on the server, which would decide
for the owner where both changed the same paragraph.
