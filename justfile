# genuine.dev — dev task runner
# Requires: just, docker, cargo, node/npm, sqlx-cli
# First time: copy .env.example → .env and fill in secrets.

set dotenv-load := true
# `.env` wins over any ambient vars (e.g. a global DATABASE_URL from another project),
# so folio always talks to its own Postgres instead of a stray one.
set dotenv-override := true

DB_URL := env_var_or_default("DATABASE_URL", "postgres://folio:folio@localhost:5432/folio")

# ── quick start ───────────────────────────────────────────────────────────────

# Start everything: Postgres + backend + frontend
dev: db-up migrate seed render-wasm
    #!/usr/bin/env bash
    set -e
    echo "Stopping existing instances on ports 3000 and 3001..."
    lsof -ti:3000,3001 | xargs kill -9 2>/dev/null || true
    echo "▶ backend  → http://localhost:3001"
    echo "▶ frontend → http://localhost:3000"
    (cd backend && cargo run --bin genuine-dev) &
    BACKEND_PID=$!
    (cd frontend && npm run dev) &
    FRONTEND_PID=$!
    
    cleanup() {
        trap - EXIT INT TERM
        echo "Shutting down..."
        kill -TERM $BACKEND_PID $FRONTEND_PID 2>/dev/null || true
        wait $BACKEND_PID $FRONTEND_PID 2>/dev/null || true
    }
    
    trap cleanup EXIT INT TERM
    
    wait $BACKEND_PID $FRONTEND_PID || true

# ── individual services ───────────────────────────────────────────────────────

# Start Postgres in Docker (detached)
db-up:
    docker compose up -d
    @echo "Waiting for Postgres…"
    @until docker compose exec postgres pg_isready -U folio -d folio -q 2>/dev/null; do sleep 1; done
    @echo "Postgres ready."

# Stop Postgres
db-down:
    docker compose down

# Apply all pending migrations
migrate:
    sqlx migrate run --source backend/migrations --database-url "{{DB_URL}}"

# Run backend only (cargo watch for auto-reload if installed)
backend: render-wasm
    cd backend && cargo run --bin genuine-dev

# Build the editor's renderer as WASM; the backend serves it at /api/editor/render.wasm
render-wasm:
    #!/usr/bin/env bash
    set -euo pipefail
    cd backend
    cargo build --locked -p genuine-render-wasm --target wasm32-unknown-unknown --profile wasm
    # The server sends a copy that stands beside the file as it is, so an old one would hide this build. Production's are made in the Dockerfile.
    rm -f target/wasm32-unknown-unknown/wasm/genuine_render_wasm.wasm.{gz,br}

# Compare every screen with its board in docs/redesign (needs the API on :3001 and a production build on :3107)
parity *screens:
    cd frontend && npm run parity:legacy && npm run parity -- {{ if screens == "" { "" } else { "--only " + replace(screens, " ", ",") } }}

# Run frontend only (Next.js dev server)
frontend:
    cd frontend && npm run dev

# Clear stale Next.js build cache (fixes HMR manifest / 500 errors)
frontend-clean:
    cd frontend && npm run clean

# ── sandbox (cloud/agent sessions; see docs/SANDBOX.md) ──────────────────────

# Install and prepare a fresh container: Postgres + pgvector, databases, wasm target, npm packages, renderer WASM.
sandbox-setup *flags:
    scripts/sandbox.sh setup {{flags}}

# Start Postgres, the API (:3001) and Next (:3107); `just sandbox-up --prod` serves a production build.
sandbox-up *flags:
    scripts/sandbox.sh up {{flags}}

# Stop the API and Next that sandbox-up started, by pid.
sandbox-down:
    scripts/sandbox.sh down

sandbox-status:
    scripts/sandbox.sh status

# Backend tests against the sandbox Postgres.
sandbox-test *args:
    scripts/sandbox.sh test {{args}}

# ── quality ───────────────────────────────────────────────────────────────────

# Everything CI checks before a push, minus the parity browser run and the Docker-backed sandbox tests.
# The backend and frontend halves run side by side, as they do in CI; their output interleaves.
ci-local:
    #!/usr/bin/env bash
    set -uo pipefail
    just ci-local-backend & backend=$!
    just ci-local-frontend & frontend=$!
    wait "$backend"; backend_status=$?
    wait "$frontend"; frontend_status=$?
    exit $(( backend_status || frontend_status ))

# Write docs/AGENT-TOOLS.md, docs/SETTINGS.md and the ladder table in docs/AGENT-GUIDE.md again from the code; tests fail when they are behind
agent-docs:
    cd backend && UPDATE_DOCS=1 cargo test --lib tool_reference
    cd frontend && UPDATE_DOCS=1 npx vitest run lib/admin/writtenDocs.test.ts

# Names and shapes of changelog entries, ADRs and migrations (scripts/entries.py)
check-docs:
    python3 scripts/entries.py check --base origin/master

ci-local-backend: db-up
    python3 scripts/check-migrations.py origin/master
    python3 scripts/entries.py check --base origin/master
    cargo fmt --manifest-path backend/Cargo.toml --all -- --check
    cargo clippy --manifest-path backend/Cargo.toml --workspace --all-targets --locked -- -D warnings
    cargo clippy --manifest-path backend/Cargo.toml --locked -p genuine-render-wasm --target wasm32-unknown-unknown -- -D warnings
    just test-backend

ci-local-frontend:
    cd frontend && npm run lint && npm run typecheck && npm test && npm run parity:legacy && npm run build

# Backend tests against the dev Postgres: every integration test clones its own database from a migrated
# template there, so no test run starts a container of its own.
test-backend: db-up
    cd backend && TEST_DATABASE_SERVER_URL=postgres://folio:folio@localhost:5432 cargo test --workspace --locked

# Every UI check (docs/UI-GUIDELINES.md): CSS and TS lint, the stylesheet scripts and the browser layout check.
check-ui base="origin/master":
    scripts/check-ui.sh {{base}}

# Unit tests for frontend lib (Vitest)
test-frontend:
    cd frontend && npm run test

# Next.js production build check
build-frontend:
    cd frontend && npm run build

# ── production deploy (VPS, Docker Compose) ──────────────────────────────────
# See docs/INDEX.md "Deploy to production" — postgres + backend + frontend +
# caddy as containers, driven by docker-compose.prod.yml + a host .env.

# Deploy master's latest CI-built images by hand (CI normally runs this per commit; see docs/DEPLOY.md).
# Pass a commit sha to deploy or roll back to that commit's images: `just prod-deploy 1a2b3c4`.
prod-deploy tag="latest":
    deploy/deploy.sh {{tag}}

# Build master on this box and deploy it without GitHub Actions (docs/DEPLOY.md, "Deploying without CI").
# Pass a commit sha to deploy that commit instead.
deploy-manual *sha:
    deploy/deploy-manual.sh {{sha}}

# Go back to the release before the current one, from the images still on this box.
rollback:
    deploy/deploy-manual.sh rollback

# Tail logs for all services (or one: `just prod-logs backend`)
prod-logs *service:
    docker compose -f docker-compose.prod.yml logs -f {{service}}

# Stop the stack (keeps volumes/data)
prod-down:
    docker compose -f docker-compose.prod.yml down

# Postgres backup into backups/ (see scripts/backup.sh); cron runs it nightly.
prod-backup:
    ./scripts/backup.sh

# Restore the newest dump (or the one given) into a throwaway database and report pass or fail.
backup-check *dump:
    ./scripts/restore-check.sh {{dump}}

# Export a full migration bundle (DB + uploads + .env) to move to a new server.
prod-export:
    ./scripts/migrate-export.sh

# Restore a migration bundle onto this (freshly-cloned) server.
prod-import bundle:
    ./scripts/migrate-import.sh {{bundle}}

# Seed demo/placeholder content into the running prod stack (backend/src/bin/seed.rs).
# Flags: --content, --demo, --landing, --wiki, --refresh (default with none: seed content + demo activity).
prod-seed *flags:
    docker compose -f docker-compose.prod.yml exec backend /app/seed {{flags}}

# Set the owner's passphrase on the running prod stack (prompts without echo; run on the VM)
prod-reset-password:
    deploy/reset-password.sh

# ESLint (Next.js app router rules)
lint-frontend:
    cd frontend && npm run lint

# ── setup (first time) ────────────────────────────────────────────────────────

# Install all dependencies (sqlx-cli + npm packages)
setup:
    cargo install sqlx-cli --no-default-features --features postgres
    cd frontend && npm install

# Insert missing seed documents (skips slugs already in the DB)
seed:
    cd backend && cargo run --bin seed

# Re-render and upsert all seed documents (after editing seed content)
seed-refresh:
    cd backend && cargo run --bin seed -- --refresh

# Eval the directives a model writes: replay recorded answers, or `live` to ask the model in Settings -> AI (spends budget)
agent-evals suite="directives" mode="recorded":
    #!/usr/bin/env bash
    set -e
    [ "{{suite}}" = directives ] || { echo "the only suite is directives"; exit 1; }
    cd backend
    if [ "{{mode}}" = live ]; then
        cargo run --bin directive-evals
    else
        cargo test -p genuine-render evals
        cargo test --lib directive_evals
    fi
