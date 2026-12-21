# Claims are indexed per document, on every save, and read back for published documents only

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Checking a draft against the author's other posts (plan §34 W5) needs the claims of every published post. Re-extracting
all bodies on each check re-parses the whole corpus; the extractor (`render::claims`) is deterministic, so its output is
derived data like links and code blocks.

## Decision
- `document_claims` (migration `20261221114931_post_claims`) holds one row per claim: id, kind, sentence, figures, cited
  addresses, paragraph and line. It is rewritten wholesale on every save by `DocumentIndexRepository::replace_claims`,
  in one transaction, like `document_links`.
- Every document is indexed whatever its status. Readers (`published_claims_except`) join `documents` and keep
  `status = 'published'`, so a scheduled publish or an unpublish needs no hook of its own.
- Existing documents are filled by the startup re-render: `RENDERER_VERSION` is 20, and `infra/rerender.rs` writes the
  claims next to the links. A change to the extractor (it lives in the render crate) bumps the same version.

## Why
One trigger (the save) and one backfill (the renderer version) already exist, so no new outbox consumer or scheduler
hook is needed. Indexing only at publish was rejected: it would miss the scheduler and unpublish paths. A row of a kind
a newer build wrote is skipped on read rather than guessed.
