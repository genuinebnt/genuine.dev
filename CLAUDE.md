# CLAUDE.md — genuine.dev

Guidance for working in this repo. Read alongside `docs/ROADMAP.md` (full plan),
`docs/ARCHITECTURE.md` (living diagrams + decision log), and
`docs/mockups/ui-ux-mockup.html` / `docs/mockups/notiq_portfolio.html` (design
system — historical reference; several shipped features postdate it).

## What this is
A Rust + React full-stack **portfolio + technical blog**, built as a **DB-backed
CMS**. Authoring is **browser-admin only** (Postgres is the single source of
truth — no git/file content ingest). Ships live to a VPS and lets the owner
write posts.

## Tech stack
**Split architecture** (ADR-013): a Rust **`axum`** JSON API (`backend/`) behind
a separate **Next.js 16 (App Router) + React 19 + TypeScript** frontend
(`frontend/`), talking over `/api` (SSR fetches server-side via
`API_INTERNAL_URL`; the browser calls it same-origin through Caddy in
production). Rust **edition 2024**.

- **Backend:** `tokio` · `sqlx` + Postgres · `comrak` + `syntect` (markdown +
  code rendering) · `tower`/`tower-http` · `tracing` · `thiserror` · `argon2` +
  `jsonwebtoken` (stateless JWT auth — no server-side session store) ·
  `lettre` (email).
- **Frontend:** SCSS theming via CSS custom properties (theme families,
  per-page overrides, per-topic fixed-hex accents), TipTap for the browser
  admin editor, Vitest for unit tests.
- CSS-variable theming (light/dark + DB-backed theme families + per-topic
  fixed-hex accents).
- Ships auth + browser editor and newsletter (double opt-in, notify-on-publish).

## Sandbox (cloud/agent sessions): start here
Run `scripts/sandbox.sh setup` once in a fresh container (about a minute, idempotent), then `scripts/sandbox.sh up` for
Postgres 16 + pgvector, the API on :3001 and Next on :3107, and `scripts/sandbox.sh down` to stop what `up` started, by pid.
`eval "$(scripts/sandbox.sh env)"` gives your shell the same env (`TEST_DATABASE_SERVER_URL`, `CARGO_INCREMENTAL=0`,
`CHROMIUM_PATH`, `localhost` site URLs); `scripts/sandbox.sh test` runs the backend tests, `scripts/sandbox.sh wasm` rebuilds the
editor's renderer WASM after any change under `backend/crates/render*`. Docker is not available, so container-backed tests
run only in CI. Full table and gotchas: [docs/SANDBOX.md](docs/SANDBOX.md). Do not hand-roll Postgres or WASM setup.

## UI changes: rules and checks
Read [docs/UI-GUIDELINES.md](docs/UI-GUIDELINES.md) before changing anything a person can see, and run `just check-ui`
before merging. A new page or panel gets a row in `frontend/parity/review/layout-screens.mjs`.

## Controls and errors: one way each
A new button, menu entry or shortcut in the editor or the assistant registers its action in `frontend/lib/actions/`
(docs/AGENT-PLAN.md §31) and runs it from there, so ⌘K and the assistant can do what the control does. A caught error is shown
with `failureWords(error, …)` (`frontend/lib/failureWords.ts`), never with `error.message`. ESLint fails a component that changes
the draft, its fields or the layout by itself (`genuine/edits-run-actions`), and the common misses of the second.

## Assistant tools: words the owner did not write
A new tool, admin read, outside server or way to send text to the assistant answers the checklist in
[docs/AGENT-THREATS.md](docs/AGENT-THREATS.md). Text a stranger could have written is returned with `ToolOutput::outside` (a
browser says `outside` or `context_outside`), and `tests/assistant_injection.rs` lists what a run that read it may do alone.

## Architecture — hexagonal-leaning (ports & adapters), backend only
Dependencies point **inward**. Keep business logic free of framework/IO types.
The frontend is a separate app and isn't part of this layering — see
`docs/ARCHITECTURE.md` §2 for the current diagram, and §13 "Known gap" for
where this is incomplete today (handlers call `infra::repo` directly; there's
no real use-case layer yet).

```
web (axum JSON API)  ─inbound adapter─▶  application (use cases)  ─▶  domain (pure)
                                              │ ports (traits)
                       infrastructure (sqlx, storage, render) ─outbound adapters─┘
```

- **domain** — entities, value objects, invariants. No `sqlx`, no `axum`, no IO.
- **application** — use cases orchestrating domain + ports (`PublishPost`, `RenderDocument`).
- **infrastructure** — concrete adapters implementing the ports.
- **web** — the axum JSON API (`api/`); handlers stay thin, map `ApiError` → HTTP.

**Define ports (traits) at the known seams**, each with one impl now and a planned
second later: `ContentRepository`, `Renderer`, `StorageBackend`, `SearchBackend`,
`AuthProvider`, `ThemeProvider`. Don't abstract elsewhere until a second impl is
real (rule of three).

Currently a single binary with module boundaries mirroring the layers; promote to a
Cargo **workspace** (crates: `domain`, `app`, `infra`, `api`, `bin`) once boundaries
stabilize — the graph must forbid `domain` importing `infra`.

## Project structure
```
backend/
  src/
    main.rs            # wiring: config, tracing, pool, router, shutdown
    server.rs           # router assembly, CORS/security headers, dev seeding
    config.rs           # env-based config
    error.rs             # top-level AppError
    domain/              # entities, value objects (Slug, color, theme, topic), invariants
    app/                 # port traits (ports.rs) — use-case extraction is a deferred refactor
    infra/               # sqlx repos, render service (comrak+syntect+directives), storage, auth, mailer
    api/                 # the web edge — axum handlers + ApiError → HTTP
  migrations/            # sqlx migrations
frontend/
  app/                   # Next.js App Router routes
  components/            # React components (incl. admin editor, navbar widgets)
  lib/                    # theme resolution, API clients, shared helpers
  styles/                 # globals.scss (theme + what readers see), owner.scss (only under /admin)
```

## Coding conventions
Code must be readable by a human picking it up cold (the MVP is AI-built; it must
not create friction when the owner learns/extends it later).

- **rustfmt + clippy clean** — `cargo clippy -- -D warnings` must pass.
- **Self-documenting names.** Functions/types/variables read like prose. No
  Hungarian notation, no abbreviations that aren't idiomatic.
- **Comments explain *why*, never *what*.** No comments that restate the code.
  Comment only non-obvious decisions, invariants, edge cases, or links to context.
- **`///` doc comments on public items** (modules, types, public fns) — concise,
  state intent/usage, not implementation.
- **Errors:** `thiserror` typed enums per layer; propagate with `?` + `From`; map
  to HTTP **only at the web edge** via `IntoResponse`. `anyhow` only in `main`/bins.
- **Type-driven domain:** newtype IDs / value objects validated on construction
  ("parse, don't validate"). Don't pass bare `String`/`Uuid` where meaning matters.
- **Dependency injection** via traits + `AppState` (`Arc<dyn Port>`). No globals,
  no singletons. Constructors take ports so tests inject fakes.
- **No leaking infrastructure types** (`PgRow`, `aws_sdk_*`, `sqlx` rows) past the
  adapter layer. Convert at the boundary with `From`/`TryFrom`.
- **Small, single-responsibility functions;** prefer composition over deep nesting.
- **Async hygiene:** no blocking calls in async; structured concurrency;
  `CancellationToken` for graceful shutdown.
- **SQL:** `sqlx` **runtime-checked** queries (`query`/`query_as` with `FromRow`),
  *not* the compile-time `query!` macros — they couple builds to a live DB and slow
  iteration (ADR-011). Correctness comes from **integration tests** (`testcontainers`)
  on the repository, not the compiler. Versioned migrations.
- **Module hygiene:** `pub(crate)` by default; a small `prelude` for common imports;
  `#[cfg(feature)]` to gate optional capabilities and keep MVP builds lean.
- **Frontend: every new `overflow-y: auto`/`overflow: auto` region needs
  `overscroll-behavior: contain`, no exceptions.** Without it, scrolling past that
  region's own limit *chains* to the nearest scrollable ancestor — and inside a
  viewport-height-capped shell (`.editor-fullbleed`, `.panel-fullbleed`: fixed
  `height`/`max-height` + `overflow: hidden`), every ancestor up to `document.body`
  is `overflow: hidden`, which clips visually but is **not** a valid scroll target,
  so the browser's search for one skips all of them and lands on `body` — scrolling
  the whole page and leaving blank space below the shell. Recurred at least twice
  in the same codebase (`.render-diags`, `.insp-body`, and others — see
  `docs/CHANGELOG.md` 2026-07-25) before this rule was written down. A flex-column
  scroll child also needs `min-height: 0` (or its own non-`visible` `overflow`,
  which gets the same automatic-minimum-size-0 treatment per spec) — otherwise it
  won't shrink to the container's bounds in the first place, same failure mode.

## Testing — quality over quantity
Test what has real risk; skip what the compiler or framework already guarantees.

**Worth testing** (write these):
- Domain invariants & value-object parsing (`Slug`, `DocumentId` — valid/invalid).
- Use-case logic with branches (publish/draft rules, slug uniqueness, auth checks).
- Rendering edge cases (`Renderer`: code highlighting, directives, malformed input).
- Repository queries with real behavior (filters, pagination, FTS) — `testcontainers`.
- Anything with a non-obvious contract or a bug that would be costly/silent.

**Not worth testing** (skip these):
- Getters/setters, trivial mappings, `From`/`Into` with no logic.
- Framework behavior (axum routing, serde derives) — that's not our code.
- Things the type system already enforces.

**How:**
- Tests are **self-explanatory**: the name states the scenario + expectation
  (`rejects_slug_with_uppercase`, `publish_sets_published_at`). Arrange-act-assert,
  minimal setup, one behavior per test.
- Backend: unit tests use **trait fakes** (fast, no IO) for domain/app; integration
  tests should use **`testcontainers`** (Postgres) for repos/handlers — not yet
  wired up (tracked in `docs/ROADMAP.md` §13 "Known gap"; today's tests are
  domain/render unit tests only). Frontend: **Vitest** for pure logic
  (`lib/*.test.ts`) — theme resolution, custom-theme derivation, etc.
- A handful of meaningful tests beats a wall of shallow ones. If a test only
  restates the implementation, don't write it.

## Avoid
- Microservices (this app is a modular monolith — the *NotiQ project* is the
  microservices showcase, not this codebase).
- Abstractions with one impl and no roadmap reason (premature generalization).
- Comments that narrate obvious code; dead code; `unwrap()`/`expect()` outside
  tests and startup wiring.

## Workflow
- Don't `git commit`/`push` unless asked. If on `main`/`master`, branch first.
- Before declaring work done: `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test`.
- Keep new code consistent with surrounding style (comment density, naming, idiom).

## Problem-solving — root cause over workarounds
- **Don't patch around a problem** when fixing the actual source is cleaner. If a
  change is turning hacky or complex, stop and ask: would adjusting an adjacent
  area — a type, a function signature, a boundary, the schema — make this simple?
- Optimize for **the design that's easiest to reason about**, not the smallest local
  diff. A larger change that simplifies the whole is better than a small one that
  adds complexity.
- No special-cases/flags bolted on to avoid a refactor the situation actually calls
  for. Refactor, keep it clean, update the docs/diagrams.

## Self-review (mandatory before declaring any code done)
Reassess every piece of code written, against this checklist:
1. **Correct** — does what's intended; edge cases and error paths handled.
2. **Idiomatic** — passes fmt + clippy; uses the patterns in this file.
3. **Clear** — self-documenting names; no comment restates code; `why`-only comments.
4. **Right layer** — no infra types leaking; logic in domain/app, not handlers.
5. **Simple** — no premature abstraction; smallest design that fits the roadmap.
State briefly what was reviewed and any trade-offs taken.

## Documentation discipline (keep `docs/` a complete handoff package)
The owner must be able to pick this repo up cold and run/understand it from `docs/`.
- **Log every addition** as its own file: `python3 scripts/entries.py new changelog <slug>`
  creates `docs/changelog/YYYY-MM-DD-<slug>.md` (a `## title` line, then one line per meaningful
  change: what + why). Never edit `docs/CHANGELOG.md`: it is the frozen archive up to 2026-12-21 and
  CI fails a new entry in it. `scripts/entries.py build-changelog` assembles the whole log.
- **Keep `docs/INDEX.md` current** — the entry point: doc map, project status,
  and the "when you pick this up" setup/run/deploy guide. Update it as the build
  progresses (fill the Setup/Run/Deploy sections during Phases 0 and 3).
- **Keep `docs/ARCHITECTURE.md` in sync** — any change to structure, boundaries,
  ports, or the **database schema** updates its diagrams (system / layer / flow /
  ER, in Mermaid) and **decision log** in the *same* change. Diagrams must never
  drift from the code. New architectural decisions = a new file, never a numbered row:
  `python3 scripts/entries.py new adr <slug>` creates `docs/adr/YYYY-MM-DD-<slug>.md`, and its id
  (what code and docs cite) is the file name, e.g. `ADR 2026-12-21-collision-free-entries`. The
  numbered table in ARCHITECTURE.md §5 ends at 209 and is history: CI fails a new row. To supersede
  an old decision mark its row ⛔ (a one-cell edit) and say which ADR replaces it; don't rewrite history.
- **Migrations are timestamped, never numbered.** `python3 scripts/entries.py new migration <slug>`
  creates `backend/migrations/YYYYMMDDHHMMSS_<slug>.sql`. Numbered files stop at 0109 (history; never
  rename or edit a merged one). Two threads can no longer pick the same number, and sqlx applies a
  migration it has not seen whatever its position. Additive only; `scripts/check-migrations.py` still
  fails edits to merged ones and data loss without `-- allow-data-loss: <why>`.
- Run `python3 scripts/entries.py check` (or `just check-docs`) before pushing: it validates these names
  and shapes and fails a duplicate id.
- New subsystems get a short doc in `docs/` when they're non-obvious; link it
  from `docs/INDEX.md`.
