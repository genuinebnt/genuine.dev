# Redesign build: progress and handoff

Where the build stands and what comes next, so a fresh session can pick it up cold. Read with
[IMPLEMENTATION.md](IMPLEMENTATION.md), the plan, and `CLAUDE.md`. Last updated 2026-11-01.

## Handover (latest)

**Where things are.** `master` holds everything up to and including **Login** and **Search (⌘K)**, each
built 1:1 from its board and checked in dark, light and 390 px. All checks were green at the last commit:
`cargo fmt`, `clippy -D warnings`, backend tests (291 unit + 22 integration, which need Docker), frontend
typecheck, ESLint and Vitest (214).

**Run it locally** (use `bash -c` for anything non-trivial; zsh quoting has broken commands before):
- Backend: `cd backend && set -a && . ../.env && set +a && BIND_ADDR=127.0.0.1:3001 cargo run --bin genuine-dev`.
  It listens on **3001**. Debug builds seed demo content, and migrations run at startup.
- Frontend: Next in headless Chrome only hydrates from a production build (`next dev` never does), so use
  `NEXT_PUBLIC_SITE_URL=http://localhost:3107 API_INTERNAL_URL=http://127.0.0.1:3001 npx next build`, then
  `npx next start -p 3107` (**3107**).
- Sign in with `ADMIN_PASSWORD` from `.env`. Sign-in takes the passphrase only (ADR-044). Five wrong
  attempts lock the form for 15 minutes; restart the backend to clear the lock while testing.
- Screenshots: Playwright from `/Users/genuinebasilnt/projects/learn-rust/web/node_modules/@playwright/test`.
  The scripts were in the session scratchpad and are gone; they are short (launch, `goto`, press ⌘K, shoot).
  Compare against the board by opening `docs/redesign/<Board>.dc.html` in the same browser.

**What was done this session.** Header, Footer, Graph, Login and Search (CHANGELOG, newest first, has each).
The backend gained `domain::login_policy`, `GET /api/status`, `infra::search`, the render's search outputs
(`search_text`, code blocks), `RENDERER_VERSION` and a startup re-render. Migrations are at **0017**.

**In progress: nothing half-done in the code.** Search is finished and committed. These parts of it are
*not verified* and should be checked next time someone has the means:
- **Ask end to end.** The Ask scope renders and the owner flow loads, but no AI key was configured locally, so
  an answer, its sources and "New draft from this" were not exercised.
- **Meaning tier.** `GET /api/search` returned `meaning: null` locally (no embedding provider). The fusion
  code is unit-tested; the live path is not.
- **`WritingIndex`'s search box** is gone: the Writing page was rebuilt from its board and filters in the browser.
- **The first startup re-render** ran on 47 seed documents locally. On a large corpus it runs in the
  background and readers see old output until it finishes.

**Pending, in order** (the owner's rule: *easier, larger pages whose data already exists first*):
1. ✅ **Errors / States / Empty** (built; see CHANGELOG 2026-11-01 and ADR-046). Was: includes "did you mean" on 404, which
   can use `pg_trgm` (already enabled). Gives the shared empty/skeleton/error components.
2. ✅ **Library** (`/admin`) and **Calendar** (`/admin/calendar`), with the lifecycle state machine
   (migration 0019, ADR-051), per-document views and best publishing slots. Still to fold in when their
   data lands: the **Series** collection (on the 0018 series record, replacing `/admin/series`, with
   editing for `series.outcomes` from 0023), the **Read to end** column (read depth, 0021) and the
   **Newsletter** aside panel (`GET /api/admin/analytics/readers`).
3. **Analytics** (board `Analytics`). Existing admin endpoints cover most of it; the latency widget needs
   §5.5, read depth needs §5.4, plus newsletter stats and "reading now". Widgets are movable, not resizable.
4. **The series record, then the topic record, reader state, popular** (phase 2 list below), then the
   reading pages: Writing, Home, Post, Topic, Series, Wiki.
   - **Migration number:** the parked series draft was called `0017_series.sql`, but `0017` is now
     `0017_search.sql`. Use **0018** for series. The draft was in the old session scratchpad and may be gone;
     rebuild it from the step list under "Phase 2".
5. The WYSIWYG editor (with the shared Rust renderer compiled to WASM), Discover, Calendar, Settings,
   Notifications, Email templates, then the phase-5 features.

**Owner actions** (not code):
- Add the CI deploy key on the VM and set the secrets (`docs/DEPLOY.md` "One-time setup", exact commands):
  `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`. Until then the deploy job fails on every push to `master`. Images
  and tests still run.
- In production, choose the *genuine* theme family in Admin → Settings → Appearance.
- Check the first GitHub-hosted CI run: the gha cache, the retag and the SSH step have not run for real.

**Known gaps.** Typed text in the old `WritingIndex` filter and the new palette are separate code paths
until the Writing page is rebuilt.

**Graph:** done, checked against the real backend. Interaction is a reducer (`lib/graphInteraction.ts`), layout is `lib/graphLayout.ts` with a perf budget, and the empty cell is built. Not ported: anneal's PNG export (no control on the board). `/graph?node=<slug>` works but nothing links to it yet.

## Editor (2026-11-01)

Built 1:1 from the `Editor` and `EditorParts` boards (ADR-059 codec, ADR-060 workspace); the old split
editor and its parts are deleted. Deviations are in IMPLEMENTATION.md. The codec benchmark
(`frontend/bench/editorCodec.mjs`) fails if the WASM path is slower than the recorded JS figures.

**Next:** structured forms for directive blocks in the Block tab (they edit source today), and the
"@ post" trigger if `[[` turns out not to be enough.

## Analytics and Notifications (2026-11-01)

Built 1:1 from the `Analytics` and `Notifications` boards and checked in dark, light and 390 px; the
deviations are in IMPLEMENTATION.md. Migration **0021** adds `page_views.view_id` and `depth`.

**Not verified** (check when someone has the means):
- **Ask your analytics** end to end: no AI key was configured locally, so no answer was produced.

**Owner decisions taken:** the Docker socket stays unmounted, so the Server view shows the API's own process
instead of a container list. Newsletter open rates would need open tracking, which the site doesn't do.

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

- **Settings and Email (2026-11-01):** one Settings page with a rail, 1:1 with `Settings`/`SettingsMore`
  (deviations in IMPLEMENTATION.md §4), and the newsletter emails from `Email`. Migrations 0024
  (`ai_calls`) and 0026 (`subscribers.topics`). Per-page theme overrides, custom themes, theme
  import/export and the site accent picker are removed at the owner's request; page widths are site
  settings now. ADR-056, ADR-057.

- **Author tools, part 1 (2026-11-01):** `/admin/tools` under the Library with draft review links
  (migration 0031, public `/r/{token}`, comments ring the bell) and writing goals (`writing_goal`
  setting, stats derived from the record). ADR-058. Still to build: content health, social card, import.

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
  - Analytics widgets are movable but not resizable. (⛔ 2026-11-01: fixed, per the board; ADR-054.)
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
2. **Owner, once:** the deploy key as a forced command and the three secrets (DEPLOY.md "One-time
   setup"). The checkout is `~/genuine.dev` on the VM shared with anneal; the server's `.env` no longer
   needs `BACKEND_IMAGE`/`FRONTEND_IMAGE` (now ignored).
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
    ADR-044), **Search (⌘K)** ✅ (four tiers fused; ADR-045), **Analytics** ✅ (Readers and Server;
    read depth, migration 0021; ADR-054) and **Notifications** ✅ (the bell's panel).
  - Done: **Library** ✅ and **Calendar** ✅ (lifecycle state machine, ADR-051).
  - Next: **Errors / States / Empty**, then **Discover**.
  - Parked: the series record (step 2 below). A working draft of its migration and domain type is in
    the session scratchpad. Rebuild it from the step list below if that is gone.
  - **Projects and About removed** (owner, 2026-11-01): no Projects or About page; the project kind is
    gone from the CMS (ADR-052, migration 0027). The `Projects` board is not built.
- **Phase 2 (in progress): the reading pages.** The boards need data the app doesn't have yet, so the
  data comes first. Order:
  1. ✅ `/blog` → `/writing`, with post URLs from `post_path` / `postPath` only.
  2. **Series record (IMPLEMENTATION.md §5.1), now.**
     - Migration **0018** (0017 is search): `series (id, slug, name, description, status)`, plus `documents.series_id` and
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
  6. **Pages, each 1:1 with its board:** Writing ✅ (deviations in IMPLEMENTATION.md), Home (Main), Post ✅ (see CHANGELOG and the Post
     deviations in IMPLEMENTATION.md), Topic, Series ✅ (rail, hero, parts, outcome cards, follow; see CHANGELOG and ADR-053), Wiki ✅ (Wiki and WikiIndex; deviations in IMPLEMENTATION.md),
     errors and states. The shared components come with the first page that uses them: the `ly-*`
     frame, rail, kbar, chips, seg, tables, `pc` cards with `cov-*` covers, timeline, pagination.

## Git state

Work goes straight to `master` (the owner authorised this). Commit on a temporary branch and fast-forward
`master` if a checkout is awkward. The first CI run on `master` fails at the deploy step until the one-time
setup in `docs/DEPLOY.md` "One-time setup" is done (deploy key and secrets).
