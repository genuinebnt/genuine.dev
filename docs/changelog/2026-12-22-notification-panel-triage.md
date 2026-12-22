## The notification panel sorts, acts, clears itself and keeps a history
- The bell panel has two groups: "Needs you" (waiting on the owner or failed, the only ones the bell counts) and "Updates", which move to Earlier once the panel has been closed. Repeats fold into one row.
- Rows act in place: approve, reply to or delete a held comment, approve a guestbook note, retry a reindex, embedding, backup or restore drill. A held comment or note shows its text.
- A notification clears itself when the thing it was about is dealt with anywhere else (ADR 2026-12-22-notifications-settle-on-read).
- Dismiss and Clear all offer Undo. Earlier keeps its timeline, its rows open their page, and "All history" pages back through everything.
- The four count tiles are gone: one line says what publishes next, the AI budget shows only from 80%, and a gear opens notification settings.
- A reindex that leaves pages out is now its own `reindex_failed` notification, a failed deploy links to Settings > Deploy, and the broken-link message reads "links now return".
- On a phone the panel opens in the shared bottom sheet, so Back closes it instead of leaving the page.
- `docs/redesign/Notifications.dc.html` shows the new panel.
