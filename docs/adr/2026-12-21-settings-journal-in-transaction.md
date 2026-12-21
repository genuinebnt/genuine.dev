# Setting and checker routes write the journal row in their own transaction

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Documents (ADR 185, 188), records (ADR 211) and series moved onto route-written journal rows. Settings were the next group: nine settings behind one port, `SiteSettingsRepository`, plus the grammar dictionary and rule switches.

## Decision
- `SiteSettingsRepository::put_noted(key, value, note)` is the one required write; `put` is `put_noted(.., None)`. The Postgres adapter writes the value, its settings history row and the journal row in one transaction; the cached wrapper invalidates the key only after it commits.
- The routes read `Noted<T>` and pass the note down; `site_blob::put<T>` does it once for every blob.
- A body that is a list is wrapped as `{items, journal}` (only topics today).

## Why
One port method covers every setting tool, so a new setting cannot forget the row. Rejected: a header for the note (the dispatch port carries only a body) and a second port for noted writes (two ways to write one value).
