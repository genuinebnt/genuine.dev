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
- **1b step 2: the header.** Next. Spec below.
- **1c:** footer v2, motion, glass. After the header.

### 1b step 2 spec: the two-tier header (board `Header.dc.html`, CSS `folio.css` lines 32–86, 1265–1284)

Build `components/Header.tsx` and replace `components/Nav.tsx`. It is mounted in `app/layout.tsx`
and `AppChrome.tsx`, and `PortfolioLayout.tsx` uses `<Nav>` too. Port the CSS verbatim into
`styles/_header.scss` and delete the old nav rules from `_nav-chrome.scss`. Tokens now match, so
copy the rules as they are.

| Board element | App source |
|---|---|
| Fixed header + 103 px spacer; skip link to `main` | New. Remove `useHideNavOnScroll` (the header must not hide). |
| Logo mark (4 squares, rotates on hover) | Replaces `TypewriterBrand`. |
| Area pills (Writing, Series, Wiki, \| Explore) with read-progress rings and `5/14` counts | Areas from `lib/navbar.ts` `NAVBAR_SECTIONS` (keep as settings). Read counts come from the local reading history (`lib/readingStats.ts` / `hooks`): read ÷ published per area. The ring is `--p` in percent. |
| Admin areas (Library, Analytics, Settings) on `/admin/*`, brand text `admin` | `pathname.startsWith("/admin")`. |
| Search field (⌘K) | Opens the existing `CommandPalette`. Placeholder text differs between public and admin. |
| Public right side: feeds, `Aa` (reading pill), dark/light toggle, theme picker popover | Toggle and picker drive `lib/theme.ts`: mode via the existing `__setTheme`, family via `THEME_FAMILIES`, accent via `__setAccent` / the empty theme default. The picker lists the families and accents from the board. |
| Signed in: edit pencil (`E`) + avatar linking to `/admin`; signed out: Subscribe CTA | `getToken()` from `lib/auth`; the pencil reuses `EditButton.tsx` logic, which is then deleted. |
| Admin right side: API latency chip, view site, theme toggle, bell (count), New post (`N`), avatar | Latency from the analytics latency endpoint (plan §5.5); the bell uses `NavbarNotifications` data. |
| Tier 2: crumb `Area / Here`, pill tabs per area with counts, right-side chips | A route → tabs table (as in the board's `TABS`). Counts come from the existing list APIs; chips: read/new this week (public), scheduled/drafts (admin). |
| Scroll progress: 2 px bar, the tip colour changes at 30/55/80 % | Replaces `ReadingProgress.tsx`, on every page; rAF-throttled as on the board. |

Delete once the header is in: `Nav.tsx`, `MobileNav.tsx` (replace it with the board's narrow layout,
or record a decision if the board has none), `TypewriterBrand.tsx`, `ReadingProgress.tsx`,
`hooks/useHideNavOnScroll`, the `navbar/*` widgets the header doesn't use, and their SCSS.
Clock, pomodoro and countdown move to off-by-default settings (§6), so keep their components.

**Done when:** every page shows the header matching the board in dark and light, at 1440 and 390,
both signed in and signed out; lint, typecheck, tests and build pass; a CHANGELOG entry exists.

## Git state

`master` is pushed and has CI/CD, phase 1a and the latest dependencies. Branch `redesign-phase1` adds the
token vocabulary step; fast-forward `master` once its CI is green. The first CI run on `master` will fail
at the deploy step until the one-time setup in `docs/DEPLOY.md` §12 is done (deploy key, secrets,
`production` environment).
