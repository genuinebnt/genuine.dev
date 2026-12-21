# A draft's title, summary, tags and image alt text are one proposal, saved through the editor's own save route

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §2 asks for `propose_metadata`. The assistant could change one passage (`docs.replace_text`), a social card and a change note, but not a draft's title, summary, tags or the alt text of its images.

## Decision
`docs.set_metadata` (T1, `requires_owner`, keyed) reads the draft, builds the save request with `docs_pack::save_request` so every other field is carried over unchanged, and saves with a `made` note holding only the changed fields. Alt text is found by the image's exact address and refused when that address is absent or used twice. Drafts only. Undo re-reads the draft and refuses when a field no longer holds what the tool put in.

## Why
Going through the save route gives revisions, validation and the change log for free, and one proposal means one Allow card and one Undo for a set of related edits. A live post's metadata is what readers and search see, so it stays the owner's call in the Metadata card. Rejected: a separate route for metadata (a second write path to keep in step); alt text by position (a guess about which picture was meant).

Not done: a registry the Metadata card and the tool share for limits, slug and cover changes, and a measure of the result (length, search snippet) on the card.
