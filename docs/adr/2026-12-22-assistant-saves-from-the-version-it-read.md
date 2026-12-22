# The assistant saves from the version it read, and proposals run one at a time

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A tool that edits a post reads it, plans the new text and posts the whole document. When the owner accepted three edits at once, three tools
read the same version and the last save won: two accepted edits were gone, with a journal row that said they had been made. The same could
happen between the assistant and the editor's autosave.

## Decision
- The runtime runs tools whose effect is `Propose` one at a time, in the order the owner allowed them. Reads still run side by side.
- `ContentRepository::upsert_expecting(doc, expected, note)` checks the stored version under a row lock, in the transaction that writes, and
  answers `AppError::EditedElsewhere` when it moved. `SaveDocument` uses it whenever a version is given, so the editor's `If-Match` check no
  longer has a gap between looking and writing.
- `POST /admin/docs` takes the version as `base_version` in the body too, because the assistant's saves are kept as a request body.
- The document tools send the version they read. On a 412 they read again, plan the same change on the new text and try again, up to eight
  times. When the change no longer fits the text, the tool says so and nothing is written.

## Why
Running in order fixes one conversation; the check in the transaction covers the rest (two conversations, the editor open beside the
assistant, several stored suggestions accepted together). Rejected: a lock on the document for a whole run, which would hold the editor's
autosave behind a slow model; and merging the texts on the server, which can join two edits into words nobody approved.
