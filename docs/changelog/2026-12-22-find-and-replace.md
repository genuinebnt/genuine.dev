## Find and replace across everything written

- **Author tools → Find and replace** lists every place a word is written, in its sentence, in titles, summaries and text. Untick the ones to leave alone, then replace the rest.
- Match capitals, whole words only, look inside code, and drafts as well as live posts are switches.
- Links, addresses, HTML and the names in `:::` blocks are never searched, because changing one breaks something the sentence does not show.
- One Undo puts every document back. A document that changed after the search is skipped and named.
- `POST /api/admin/find-in-writing` and `/replace-in-writing`; the search rules are `domain/find_in_writing.rs`.
