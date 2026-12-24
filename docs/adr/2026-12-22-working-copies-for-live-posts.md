# A live post is edited on a working copy, and "Publish changes" is the ordinary save

- Date: 2026-12-22
- Status: ✅ accepted

## Context
Plan §39 adopted a working copy on 2026-12-17: a live post had no server-side draft, its edits lived in the browser tab until Update, and autosave was off for it. The assistant's staged edits (ADR 202) sit beside that and are applied by the owner in the editor.

## Decision
Table `document_working_copies` (additive, one row per document, foreign key to `documents` with cascade): the pending title, summary, body, cover, metadata, the live version it was started from, and `closed_at` / `closed_how`. `GET`, `PUT` and `DELETE /admin/docs/{slug}/working-copy` read, autosave and discard it; a draft is refused (it is saved directly). While a copy is open the live row is untouched and every public read, search and retrieval ignores the table.

"Publish changes" is not a second write path: it is the editor's existing save of the live post (`POST /admin/docs`, with `If-Match`), so rendering, links, revisions, slug, status and series stay in `SaveDocument`. A save from the editor closes the open copy as `published`; a save by the assistant leaves it alone. The copy keeps the live version it was started from while it is open, so the editor holds that as its `If-Match` and the existing "edited elsewhere" Compare flow is the answer when the live post moved on.

A discarded or published copy is closed, never deleted: the last pending text stays in the table until the next edit of the same post starts the row again.

## Consequences
(Until 2026-12-24, see ADR 2026-12-24-assistant-changes-to-a-live-post-are-pending-changes.) The assistant has no route to the copy: it stages an edit for the owner (ADR 202), who applies it in the editor, which autosaves it to the copy. Not covered yet: the content backup (§49) does not export working copies, and the assistant cannot prepare a copy by itself.

## Rejected
A `POST .../publish` that applies the copy on the server: it would copy only title, summary, body, cover and metadata, so a slug, status or series change made in the same session would be lost, and it duplicates the save use case.
