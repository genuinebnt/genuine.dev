## One health list
- Site health (`/admin/health`) is now the one list: links that did not answer, old crate versions, pages missing from search and unproven backups moved there from Author tools, next to what it already had. Each row says which link is dead and which version is newest, and any page can be ignored; the backups cannot.
- Author tools keeps a short count, each row opening its list. The Library panel and the pinned "Broken links" card count from the same board, so the numbers agree.
- `GET /api/admin/health` and its report are gone; `api/health.rs` keeps the editor's link check. Notifications and insights about links, alt text and lonely posts open the right row.
- ⌘K: "errors" and "uptime" find Server analytics, "export" finds Settings → Backup, "broken links" and "alt text" find Site health.
