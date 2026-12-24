# genuine.dev

A Rust + React full-stack **portfolio + technical blog**, built as a **DB-backed CMS**.
Authoring happens entirely in a browser admin — Postgres is the single source of
truth, no git/markdown ingest step.

## Stack

- **Backend** (`backend/`) — Rust (edition 2024), `axum` JSON API, `sqlx` + Postgres,
  `comrak` + `syntect` for markdown/code rendering, JWT auth, hexagonal-leaning module
  layout (`domain/` → `app/` → `infra/`, with `api/` as the web edge).
- **Frontend** (`frontend/`) — Next.js 16 (App Router) + React 19 + TypeScript,
  SCSS theming (CSS custom properties), TipTap for the browser admin editor.
- **Deploy** — single VPS, Docker Compose (postgres + backend + frontend + Caddy),
  Caddy for automatic TLS + reverse-proxy, GitHub Actions builds and pushes images
  to GHCR on push to `master`.

## Features

- Posts, projects, and pages authored in a browser editor (TipTap, serializes to
  Markdown) with revision history, scheduled publishing, and a media library.
- `:::` block directives (timelines, callouts, portfolio blocks, …) rendered
  server-side alongside syntax-highlighted code (line numbers, filenames, diffs).
- Multi-chapter **wiki books**, DB-backed **theme families** (dark/light + custom
  palettes + per-topic accents, applied before first paint), and an installable **PWA**.
- Newsletter (double opt-in + notify-on-publish), self-hosted comments, reactions,
  first-party analytics dashboard (no third-party tracker), RSS/JSON feeds, sitemap.

## Repository layout

```
backend/     Rust axum API — domain / app / infra / api layers, migrations/, bin/seed.rs
frontend/    Next.js App Router — app/ routes, components/, lib/, styles/
scripts/     backup.sh, server-setup.sh, migrate-export.sh, migrate-import.sh
docs/        INDEX.md (entry point), ROADMAP.md, ARCHITECTURE.md, CHANGELOG.md
docker-compose.yml         local Postgres
docker-compose.prod.yml    full production stack
gateway/Caddyfile          prod reverse-proxy + TLS
justfile                   task runner (see command reference below)
```

## Local development

**Prerequisites:** Rust 1.97.1+ (edition 2024), Node 22+, Docker + Docker Compose, and
[`just`](https://github.com/casey/just) (`brew install just`).

```bash
cp .env.example .env    # first time only — fill in secrets
just setup              # install sqlx-cli + npm packages (first time only)
just dev                # Postgres (Docker) + migrate + seed + backend :3001 + frontend :3000
```

- Site: <http://localhost:3000> · API health: <http://localhost:3001/healthz>
- Admin: <http://localhost:3000/admin/login> — dev credentials `admin` / `admin`
  (also reachable via the `⌘K` palette → "Admin login").

`just dev` runs the whole stack with one process; `Ctrl-C` tears it all down. To run
pieces individually, use `just db-up`, `just backend`, `just frontend` in separate shells.

### Environment variables

The root **`.env`** (loaded automatically by the `justfile`) drives local dev:

| Var | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection (default `postgres://folio:folio@localhost:5432/folio`) |
| `JWT_SECRET` | Signs admin JWTs — any long random string |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Single-user admin credentials |
| `UPLOAD_DIR` | Where uploaded media is written (default `./uploads`) |
| `SITE_URL` / `NEXT_PUBLIC_SITE_URL` | Canonical URL for feeds, OG tags, robots/sitemap |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USERNAME` / `SMTP_PASSWORD` / `MAIL_FROM` | Newsletter email — leave blank to log emails instead of sending |

Production uses a **separate host `.env`** next to `docker-compose.prod.yml` (see below).

## Command reference

| Command | What it does |
| --- | --- |
| `just dev` | Postgres + migrate + seed + backend + frontend (one process) |
| `just setup` | Install `sqlx-cli` and frontend npm packages (first time) |
| `just db-up` / `just db-down` | Start / stop the local Postgres container |
| `just migrate` | Apply pending SQL migrations (`backend/migrations/`) |
| `just backend` / `just frontend` | Run one service on its own |
| `just frontend-clean` | Clear the Next.js build cache (fixes HMR/500s) |
| `just seed` | Insert missing seed documents (skips existing slugs) |
| `just seed-refresh` | Re-render and upsert all seed documents |
| `just ci-local` | Everything CI checks, locally: migration safety, fmt, clippy (workspace and WASM), backend tests, frontend lint, types, tests and build; backend and frontend run side by side (`just ci-local-backend`, `just ci-local-frontend`) |
| `just test-backend` | The backend tests against the dev Postgres (each test clones its own database from a migrated template, so no container starts per test) |
| `just test-frontend` / `just lint-frontend` / `just build-frontend` | Frontend Vitest / ESLint / production build |
| `just prod-deploy [sha]` | Deploy CI-built images (latest, or a commit to roll back to) via `deploy/deploy.sh` |
| `just deploy-manual [sha]` | On the VM: build master's images there and deploy them, with no CI or registry (use when Actions can't run) |
| `just rollback` | On the VM: back to the previous release's images still on the box |
| `just prod-logs [service]` | Tail logs (all, or one service) |
| `just prod-down` | Stop the stack (keeps volumes/data) |
| `just prod-seed [flags]` | Seed content into the running prod stack |
| `just prod-backup` | One-off Postgres backup into `backups/` (`scripts/backup.sh`) |
| `just prod-export` | Bundle DB + uploads + `.env` for a server move |
| `just prod-import <bundle>` | Restore a migration bundle onto this server |

**Quality gate before declaring work done:** `just ci-local` (what CI checks, minus the parity browser run
and the Docker-backed sandbox tests).

## Production deployment

The whole stack — Postgres, the Rust API, the Next.js frontend, and Caddy (TLS +
reverse-proxy) — runs as containers from `docker-compose.prod.yml`, driven by a host
`.env`. `mem_limit`s target a 2 vCPU / 4 GB box.

> **The server only needs Docker, Compose, and git** (plus `just` for the convenience
> recipes). Rust, Node, and `sqlx-cli` are **not** installed on the host — they live
> only inside the Docker builder stages, so builds and migrations happen entirely in
> containers. `server-setup.sh` installs everything required.

**1. Provision the server** (fresh Ubuntu). `server-setup.sh` is self-contained, so
copy just that one file over and run it — no repo or toolchain needed yet (the repo is
private, so raw `curl` from GitHub won't work anonymously):

```bash
scp scripts/server-setup.sh root@NEW_IP:/root/
ssh root@NEW_IP 'bash /root/server-setup.sh'
```

Installs Docker + compose, git, `just`, a firewall (22/80/443), a swapfile,
unattended security upgrades, and a non-root **`deploy`** user (sudo + `docker`
group, reusing root's SSH key). Idempotent. It does **not** disable root login —
do that manually after confirming `ssh deploy@NEW_IP` works (the script prints the
exact command), so you can't lock yourself out. Run the app as `deploy` from here on.

**2. Get the repo onto the box.** Either clone it (auth required — a GitHub token or a
[deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys)
on the box), or copy your local checkout over:

```bash
git clone git@github.com:<you>/genuine.dev.git genuine.dev   # needs a key/token on the box
# — or, from your machine:
rsync -az --exclude node_modules --exclude target --exclude .next ./ deploy@NEW_IP:~/genuine.dev/
```

**3. Configure.** Create a host `.env` next to `docker-compose.prod.yml`:

```dotenv
POSTGRES_PASSWORD=<strong>        # generate with: openssl rand -hex 24  (hex avoids URL-unsafe chars)
JWT_SECRET=<long-random>
ADMIN_USERNAME=admin
ADMIN_PASSWORD=<strong>           # REQUIRED — no prod default
SITE_URL=https://yourdomain
DOMAIN=yourdomain
# Optional: SMTP_HOST/PORT/USERNAME/PASSWORD/MAIL_FROM  (else emails are logged)
```

```bash
mkdir -p uploads && sudo chown -R 65532:65532 uploads   # backend runs as distroless uid 65532
```

**4. DNS.** Point an `A` record at the server (this project uses Cloudflare with the
proxy on). Caddy auto-provisions TLS for `$DOMAIN` on first start.

**5. Launch:**

```bash
docker login ghcr.io     # once, with a read:packages token (images are private)
just prod-deploy         # pull CI-built images + start; migrations run on startup
just prod-seed --landing  # optional: seed starter content
```

**6. Ongoing:**

- Update: automatic. Every green commit on `master` deploys itself (GitHub Actions; owner-only setup in `docs/DEPLOY.md` "One-time setup"). By hand: `just prod-deploy [sha]`.
- Logs: `just prod-logs` (or `just prod-logs backend`).
- Backups: cron `just prod-backup` (pg_dump → `backups/`, newest 14 kept; every deploy takes one first; add an offsite copy).

> **SSH note:** if the domain is Cloudflare-proxied, `ssh user@yourdomain` won't reach
> the box (Cloudflare doesn't proxy port 22). SSH to the **origin IP** directly, or add
> a DNS-only (grey-cloud) `ssh.` record.

## Migrating to a new server

The stateful things to move are the **Postgres DB**, the **`uploads/`** media
(untracked by git/DB), and the **`.env`** secrets. Caddy re-obtains TLS on the new box.

```bash
# 1. provision the new box (copy the self-contained script over first)
scp scripts/server-setup.sh root@NEW_IP:/root/
ssh root@NEW_IP 'bash /root/server-setup.sh'

# 2. get the repo onto the new box (clone with a key/token, or rsync your checkout)
ssh deploy@NEW_IP 'git clone git@github.com:<you>/genuine.dev.git genuine.dev'

# 3. old box:  bundle everything
just prod-export                         # → genuine-migration-<ts>.tar.gz

# 4. copy the bundle over (use the origin IP, not the proxied hostname)
scp genuine-migration-*.tar.gz deploy@NEW_IP:~/genuine.dev/

# 5. new box:  restore + start
ssh deploy@NEW_IP 'cd genuine.dev && just prod-import genuine-migration-*.tar.gz'

# 6. repoint DNS (Cloudflare A record) → new IP
```

`migrate-import.sh` restores `.env` + uploads, brings Postgres up alone and loads the
dump **before** the backend starts (so its migrations don't race the restore), then
builds and starts the full stack.

## Documentation

Start in [`docs/INDEX.md`](docs/INDEX.md) — the project's real entry point: doc map,
current status, and setup/run/deploy detail. See also
[`docs/ROADMAP.md`](docs/ROADMAP.md) (the plan),
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (living diagrams + decision log), and
[`docs/CHANGELOG.md`](docs/CHANGELOG.md) (dated history). Coding conventions live in
[`CLAUDE.md`](CLAUDE.md).

## License

[MIT](LICENSE)
