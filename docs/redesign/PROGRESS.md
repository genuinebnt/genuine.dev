# Redesign build: progress and handoff

Where the build stands and what comes next, so a fresh session can pick it up cold. Read with
[IMPLEMENTATION.md](IMPLEMENTATION.md), the plan, and `CLAUDE.md`. Last updated 2026-11-01.

## Standing rules from the owner

- Delete superseded code in the same change, in the frontend and the backend alike. No shims and no
  `v2` twins. Old URLs get redirects. (IMPLEMENTATION.md §1 and §6.)
- No workarounds. If something doesn't fit cleanly, rework the structure, even when the change is
  large. A regex standing in for a grammar, stringly-typed state or a duplicate parser counts as a
  workaround.
- Every mockup change also goes to `docs/redesign/` and gets re-bundled (`python3 bundle.py`).
- Glassy, translucent surfaces for floating UI. Don't sync the old `docs/mockups`.

- **1:1 parity with the boards.** Each phase ports its boards exactly (layout, components, states, motion,
  copy), and is checked side by side with the board in dark and light at 1440 and 390 wide before it
  counts as done. Any deliberate deviation is written into IMPLEMENTATION.md.
- **Production has no data yet,** so schema reworks (document lifecycle columns, dropping `comments`,
  and so on) can be done directly, without data-migration ceremony.

## Done

- **Mockup:** committed as `9b656c1` on branch `redesign-mockup`. It holds the boards, `folio.css`,
  `index.html` (open it in a browser) and IMPLEMENTATION.md.
- **Phase 1a (uncommitted, on `redesign-mockup`):**
  - The `genuine` / `genuine-light` theme family is the default, and an empty site accent means "the
    theme's own accent".
  - JetBrains Mono is the default code font; prose ligatures are on; `html[data-ligatures]` exists.
  - Files: `backend/src/domain/theme.rs`, `frontend/lib/{theme,fonts,themePalettes}.ts`,
    `theme.test.ts`, `frontend/app/admin/settings/theme/page.tsx`,
    `frontend/styles/{_tokens,_admin-settings}.scss`.
  - Verified: cargo fmt, clippy and test pass; vitest, lint, tsc and `next build` pass; checked in a
    production build in dark and light.
  - Owner action: in prod, pick the genuine family in Admin → Settings → Theme, because the stored
    setting overrides the default.
- **Added to the plan (IMPLEMENTATION.md):**
  - Analytics widgets are movable but not resizable.
  - The split editor becomes WYSIWYG.
  - Replace, don't accumulate; no workarounds; a clean-code gate on every PR.
  - Harper false positives in directive blocks: cause found, fix designed (§4 item 7).
  - "Rendering, parsing and search": one Rust renderer compiled to WASM for the editor (measured: about
    870 KB gzip and 0.5 ms per render); keep comrak; no tree-sitter; domain state machines for
    document, subscriber and outbox; a client trigram index for ⌘K plus weighted FTS, pg_trgm and
    pgvector.

## CI/CD: built, not yet live

Done (see CHANGELOG 2026-11-01 and `docs/DEPLOY.md` §12):
- The workflow, deploy scripts, compose healthchecks, image fixes, dependency upgrades and speed-ups.
- All checks pass locally:
  - Backend: fmt, clippy, tests (272 + 18), `cargo audit`.
  - Frontend: lint, vitest, build, `npm audit --audit-level=high`.
  - actionlint and shellcheck.
- `docker compose up --wait` reported the backend image healthy against a real Postgres. The frontend
  image is healthy with no API. It refuses to build without `NEXT_PUBLIC_SITE_URL`.

Still to do, in order:
1. **Owner:** decide what to commit. The branch is `redesign-mockup`, and the CI/CD fix needs to reach
   `master` to take effect. Suggest a separate branch or PR for CI/CD plus the dependency upgrades,
   apart from the redesign phase-1a work.
2. **Owner, once:** the deploy key as a forced command, the three secrets and the `production`
   environment (DEPLOY.md §12). Check the server's checkout path, which is `/srv/folio` in the runbook,
   and that the server's `.env` no longer needs `BACKEND_IMAGE`/`FRONTEND_IMAGE` (now ignored).
3. **The first deploy runs the new `deploy.sh`.** The running containers carry no revision label, so
   that first deploy can't auto-roll back; watch it. The Caddyfile is unchanged, so the gateway isn't
   recreated.
4. Not verified end to end: the GitHub-hosted run itself (gha cache, the retag, SSH). Check the first
   master run.

## Phase 1 status

- **1a** ✅ The genuine theme family is the default (commit `114ee56`).
- **1b step 1** ✅ The frontend uses the boards' CSS token vocabulary (`--panel`, `--raise`,
  `--line`/`--line2`, `--fg`/`--mut`/`--dim`, `--vio`/`--grn`/`--fnc`/`--bad`, plus their `-bg`
  tints). Board CSS therefore ports without translation (commit on `redesign-phase1`). Rendering is
  unchanged, verified by screenshot.
- **1b step 2** ✅ The header, navigation settings and shortcuts (see CHANGELOG). Verified in a production
  build: dark, light, 390 px, signed in and out, admin.
- **1c** ✅ Footer v2 (see CHANGELOG). The motion partial holds the RGB words; more motion and glass are
  ported with the components that use them.
- **Order changed by the owner (2026-11-01): build the biggest pages whose data already exists
  first; the deep data changes wait until a page needs them.**
  - Done: **Graph** ✅, **Login** ✅ (passphrase-only sign-in, server-side lock policy, `/api/status`;
    ADR-044).
  - Next: **Search (⌘K)**, **Errors / States / Empty**, then **Library** (`/admin`; needs a per-document
    views endpoint and the document lifecycle state machine), **Analytics** (only the latency widget
    needs §5.5), then **Discover**.
  - Parked: the series record (step 2 below). A working draft of its migration and domain type is in
    the session scratchpad. Rebuild it from the step list below if that is gone.
  - Known gap: project nodes link to `/projects/<slug>`, which has no route yet (the Projects board
    restores it). Next prefetches those links and gets 404s.
- **Phase 2 (in progress): the reading pages.** The boards need data the app doesn't have yet, so the
  data comes first. Order:
  1. ✅ `/blog` → `/writing`, with post URLs from `post_path` / `postPath` only.
  2. **Series record (IMPLEMENTATION.md §5.1), now.**
     - Migration 0017: `series (id, slug, name, description, status)`, plus `documents.series_id` and
       `series_part`. Migrate the data out of `metadata.series`, then delete that key.
     - `Document.series: Option<SeriesPlacement { slug, name, part }>`, filled by `select_cols!`
       subselects; every query is `from documents` without an alias.
     - Callers to switch:
       - Backend: `domain::graph` (series edges), `infra/graph.rs`, `get_series_neighbors`,
         `set_series_order`, `embeddings_repo::nearest_chunks`, `NavSummary`, `api/content.rs:301`
         (subtitle), `api/ai/chat.rs`, admin `reorder_series`, `remove_from_series`, and the seed.
       - Frontend: `lib/series.ts` (grouping), `lib/metadata.ts`, the editor's series field
         (`formState`, `EditorMetaTab`), the admin series page, and `PostItem` (a new `series` field).
     - API: `GET /api/series` (list, with parts), and admin CRUD for name, description and status.
  3. **Topic record:** `topic_colors` becomes `topics (key, label, color, description)`. Settings →
     Topics edits all four.
  4. **Reader state in the browser:** `lib/readHistory.ts` keeps per-post progress (for "started" and
     continue-reading), plus saved posts (`lib/savedPosts.ts`).
  5. **`GET /api/popular?days=30&limit=3`**, from `page_views` (titles and ranks only).
  6. **Pages, each 1:1 with its board:** Writing, Home (Main), Post, Topic, Series, Wiki, Projects,
     errors and states. The shared components come with the first page that uses them: the `ly-*`
     frame, rail, kbar, chips, seg, tables, `pc` cards with `cov-*` covers, timeline, pagination.

## Git state

`master` is pushed and has CI/CD, phase 1a and the latest dependencies. Branch `redesign-phase1` adds the
token vocabulary step; fast-forward `master` once its CI is green. The first CI run on `master` will fail
at the deploy step until the one-time setup in `docs/DEPLOY.md` §12 is done (deploy key, secrets,
`production` environment).
