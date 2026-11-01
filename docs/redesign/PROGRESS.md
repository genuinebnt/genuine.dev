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

## Next after CI/CD

Phase 1b: the two-tier header (fixed, pill tabs, colour-reveal progress, theme picker, skip link),
which replaces `Nav.tsx` and the navbar widgets it absorbs. Then 1c: footer v2, motion and glass.
See IMPLEMENTATION.md §3 and §7.

## Not committed yet

Everything since `9b656c1`. The working tree also has the owner's own edits: `docs/ROADMAP.md`,
`docs/INDEX.md`, the deleted `docs/mockups/*`, and the untracked `BLOG-PAGES-PLAN.md` and
`DOCUMENT-GRAMMAR.md`. Ask before committing them.
