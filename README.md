# genuine.dev

A Rust + React full-stack **portfolio + technical blog**, built as a **DB-backed CMS**.
Authoring happens entirely in a browser admin — Postgres is the single source of
truth, no git/markdown ingest step.

## Stack

- **Backend** (`backend/`) — Rust, `axum` JSON API, `sqlx` + Postgres, `comrak` +
  `syntect` for markdown/code rendering, JWT auth, hexagonal-leaning module layout
  (`domain/` → `app/` → `infra/`, with `api/` as the web edge).
- **Frontend** (`frontend/`) — Next.js 16 (App Router) + React 19 + TypeScript,
  SCSS theming (CSS custom properties), TipTap for the browser admin editor.
- **Deploy** — single VPS, Docker Compose, Caddy for TLS/reverse-proxy, GitHub
  Actions builds and pushes images to GHCR on push to `master`.

## Features

- Posts, projects, and pages authored in a browser editor (TipTap, serializes to
  Markdown) with revision history, scheduled publishing, and a media library.
- `:::` block directives (timelines, callouts, portfolio blocks, …) rendered
  server-side alongside syntax-highlighted code (line numbers, filenames, diffs).
- Seven DB-backed theme families (each with dark/light variants) plus
  owner-defined custom palettes, per-page-family overrides, and fixed per-topic
  accent colors — all configurable from Settings, applied before first paint.
- Newsletter (double opt-in + notify-on-publish), self-hosted comments,
  reactions, first-party analytics (no third-party tracker), RSS/JSON feeds and
  a sitemap.

## Quickstart

Prerequisites: Rust 1.93+ (edition 2024), Node 22+, Docker + Docker Compose, and
`just` (`brew install just`).

```bash
cp .env.example .env    # first time only
just setup              # sqlx-cli + npm install (first time)
just dev                 # Postgres + migrate + seed + backend :3001 + frontend :3000
```

- Site: http://localhost:3000 · API health check: http://localhost:3001/healthz
- Admin: http://localhost:3000/admin/login — dev credentials `admin` / `admin`
- Quality gates: `just check` (backend) · `cd frontend && npm run lint && npm test && npm run build`

## Documentation

Start in [`docs/INDEX.md`](docs/INDEX.md) — the project's real entry point: doc
map, current status, and full setup/run/deploy instructions. Also see
[`docs/ROADMAP.md`](docs/ROADMAP.md) (the plan) and
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (living diagrams + decision log).
Coding conventions live in [`CLAUDE.md`](CLAUDE.md).

## License

[MIT](LICENSE)
