## A live post can keep pending changes on the server
- New table `document_working_copies` and routes `GET`, `PUT`, `DELETE /admin/docs/{slug}/working-copy` (plan §39): the pending title, summary, body, cover and metadata of a post that is live, kept apart from what readers see. A draft is refused. The owner's save of the live post closes the copy as published; discarding closes it as discarded and keeps the text.
- Tests on Postgres: pending text is invisible to search and the live row, an open copy keeps the version it started from, a closed copy starts again from the live version.
