# A post is split into a series by rule, the model only names the parts, and the route journals itself

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §65.5 C5: a long post becomes a proposed series with a recap at the top of each part, links between them, nothing published, and a way back.

## Decision
The editor cuts at headings (`lib/editor/split.ts`: parts of at least 600 words, as equal as the headings allow, never inside a block). `POST /admin/ai/split` only names each part and writes its one-line recap; `judge` checks the count, distinct titles and a plain recap, with one repair round. `POST /admin/series/split` makes a draft series (`in_progress`) and one draft per part, all or nothing, each opening with `> **Previously.**` or `> **In this part.**` and ending with `Previous: … · Next: …` (`domain::series_split`). Nothing is published and the original post is neither read nor written by the server. The route writes its own `series.split_post` journal row (`drafts_pack::journal_split`) unless the assistant's `x-assistant-run` header is present, because the assistant journals what it does itself. Undo removes the drafts and then the series only while each draft is untouched and the series holds only them; Redo calls the route again. `api::series` is `pub` so `tests/series_split.rs` can drive the handler against Postgres.

## Why
A model asked for cut points can move or drop text; cutting by rule keeps every word of the post. The existing journal already holds "made" rows, so no new table was needed. Rejected: asking the model for the cut points, and a separate journal table.
