#!/usr/bin/env bash
# One-command dev sandbox for cloud/agent sessions: Postgres 16 + pgvector, the wasm target, the editor's
# renderer WASM, a dev and a scratch database, and the backend and Next dev server started and stopped by pid.
# See docs/SANDBOX.md. Needs root (apt, pg_ctlcluster) and outbound network for the first `setup`.
#
#   scripts/sandbox.sh setup [--warm]   install and prepare everything; --warm also compiles the backend and its tests
#   scripts/sandbox.sh up [--prod]      start Postgres, the backend (:3001) and Next (:3107; --prod = build + next start)
#   scripts/sandbox.sh down             stop the backend and Next this script started (Postgres keeps running)
#   scripts/sandbox.sh status           what is running and where
#   scripts/sandbox.sh env              print `export` lines; use `eval "$(scripts/sandbox.sh env)"`
#   scripts/sandbox.sh wasm             rebuild the editor's renderer WASM (after any change under backend/crates/render*)
#   scripts/sandbox.sh reset-db [name]  drop and recreate the dev database (default) or the scratch one
#   scripts/sandbox.sh token            print an owner login token from the running API (for curl: -H "Authorization: Bearer $(...)")
#   scripts/sandbox.sh test [args]      `cargo test --workspace --locked` against the sandbox Postgres
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STATE="$ROOT/.sandbox"
PG_VERSION=16
PG_PASSWORD=postgres
PG_SERVER_URL="postgres://postgres:${PG_PASSWORD}@localhost:5432"
DEV_DB=genuine_dev
SCRATCH_DB=genuine_scratch
API_PORT=3001
WEB_PORT=3107
# Uncompressed on purpose: the API serves a `.gz` sibling when one exists, and a stale one hides a rebuild.
WASM_FILE="$ROOT/backend/target/wasm32-unknown-unknown/wasm/genuine_render_wasm.wasm"
ADMIN_PASSWORD=admin12345

say() { printf '▶ %s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

# `localhost`, never 127.0.0.1: the API's CORS allow-list and the admin cookie are keyed on SITE_URL's host.
sandbox_env() {
    cat <<EOF
export CARGO_INCREMENTAL=0
export DATABASE_URL=$PG_SERVER_URL/$DEV_DB
export TEST_DATABASE_SERVER_URL=$PG_SERVER_URL
export SCRATCH_DATABASE_URL=$PG_SERVER_URL/$SCRATCH_DB
export BIND_ADDR=127.0.0.1:$API_PORT
export ADMIN_USERNAME=admin
export ADMIN_PASSWORD=$ADMIN_PASSWORD
export JWT_SECRET=sandbox-only-jwt-secret-not-for-production
export SITE_URL=http://localhost:$WEB_PORT
export NEXT_PUBLIC_SITE_URL=http://localhost:$WEB_PORT
export API_INTERNAL_URL=http://localhost:$API_PORT
export NEXT_PUBLIC_API_URL=http://localhost:$API_PORT
export RENDER_WASM_PATH=$WASM_FILE
export UPLOAD_DIR=$STATE/uploads
export CHROMIUM_PATH=/opt/pw-browsers/chromium
export PARITY_PASSPHRASE=$ADMIN_PASSWORD
EOF
}

load_env() { eval "$(sandbox_env)"; }

as_postgres() { su postgres -c "$*"; }

psql_admin() { PGPASSWORD=$PG_PASSWORD psql -h localhost -U postgres -v ON_ERROR_STOP=1 -qtA "$@"; }

postgres_running() { pg_lsclusters -h | awk -v v="$PG_VERSION" '$1==v && $2=="main" && $4=="online" {found=1} END {exit !found}'; }

install_postgres_packages() {
    if dpkg -s "postgresql-$PG_VERSION-pgvector" >/dev/null 2>&1 && command -v just >/dev/null; then return; fi
    say "installing pgvector and just"
    apt-get update -qq
    apt-get install -y -qq "postgresql-$PG_VERSION-pgvector" just lsof >/dev/null
}

start_postgres() {
    postgres_running && return
    say "starting Postgres $PG_VERSION"
    pg_ctlcluster "$PG_VERSION" main start
    until as_postgres "pg_isready -q"; do sleep 0.3; done
}

# Everything here is throwaway, so durability is traded for speed: the test suite clones a migrated database per test.
configure_postgres() {
    as_postgres "psql -qtA -c \"alter user postgres password '$PG_PASSWORD'\"" >/dev/null
    as_postgres "psql -qtA -c \"alter system set fsync = off\" -c \"alter system set synchronous_commit = off\" -c \"alter system set full_page_writes = off\" -c \"alter system set max_connections = 300\"" >/dev/null
    # max_connections needs a restart, the rest a reload.
    pg_ctlcluster "$PG_VERSION" main restart
    until as_postgres "pg_isready -q"; do sleep 0.3; done
}

ensure_database() {
    local name=$1
    if [ "$(psql_admin -d postgres -c "select 1 from pg_database where datname = '$name'")" != 1 ]; then
        psql_admin -d postgres -c "create database $name"
    fi
}

ensure_toolchain() {
    # The repository's dependencies track current stable; an older preinstalled rustc fails the build on `rust-version`.
    rustup update stable >/dev/null 2>&1 || say "rustup update failed; if a build complains about rust-version, pass --ignore-rust-version to cargo"
    rustup target add wasm32-unknown-unknown >/dev/null
}

build_wasm() {
    load_env
    say "building the editor's renderer WASM"
    (cd "$ROOT/backend" && cargo build --locked -p genuine-render-wasm --target wasm32-unknown-unknown --profile wasm)
    rm -f "$WASM_FILE".{gz,br}
}

install_frontend() {
    say "installing frontend packages"
    (cd "$ROOT/frontend" && npm ci --no-audit --no-fund --loglevel=error)
}

pid_alive() { [ -f "$STATE/$1.pid" ] && kill -0 "$(cat "$STATE/$1.pid")" 2>/dev/null; }

# Spawn detached, remember the pid, and wait for the port so `up` returns only when the service answers.
start_service() {
    local name=$1 port=$2 workdir=$3
    shift 3
    if pid_alive "$name"; then say "$name already running (pid $(cat "$STATE/$name.pid"))"; return; fi
    # The wrapper shell writes its own pid and then becomes the service, so the pid is the real one even if
    # `setsid` forks; being its own session leader makes the pid also the process group `stop_service` signals.
    (cd "$workdir"; setsid bash -c 'echo $$ >"$0"; exec "$@"' "$STATE/$name.pid" "$@" >"$STATE/$name.log" 2>&1 </dev/null &)
    until [ -s "$STATE/$name.pid" ]; do sleep 0.1; done
    say "$name starting (pid $(cat "$STATE/$name.pid"), log $STATE/$name.log)"
    local tries=0
    # Any HTTP answer counts as up (the API has no page at /); curl only fails when nothing is listening.
    until curl -s -o /dev/null "http://localhost:$port/"; do
        pid_alive "$name" || { tail -n 30 "$STATE/$name.log" >&2; die "$name exited during startup"; }
        tries=$((tries + 1))
        [ "$tries" -lt 600 ] || die "$name did not answer on :$port within 5 minutes"
        sleep 0.5
    done
    say "$name up on :$port"
}

stop_service() {
    local name=$1
    if pid_alive "$name"; then
        local pid
        pid=$(cat "$STATE/$name.pid")
        # setsid made the service its own process group; the group also covers `next dev`'s children.
        kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
        for _ in $(seq 1 40); do kill -0 "$pid" 2>/dev/null || break; sleep 0.25; done
        kill -KILL -- "-$pid" 2>/dev/null || true
        say "$name stopped"
    fi
    rm -f "$STATE/$name.pid"
}

cmd_setup() {
    [ "$(id -u)" = 0 ] || die "setup needs root (apt, pg_ctlcluster)"
    mkdir -p "$STATE/uploads"
    install_postgres_packages
    start_postgres
    configure_postgres
    ensure_database "$DEV_DB"
    ensure_database "$SCRATCH_DB"
    ensure_toolchain
    install_frontend
    build_wasm
    if [ "${1:-}" = "--warm" ]; then
        load_env
        say "compiling the backend and its tests (a few minutes, once)"
        (cd "$ROOT/backend" && cargo build --locked --bin genuine-dev --bin seed && cargo test --workspace --locked --no-run)
    fi
    say "ready. Next: scripts/sandbox.sh up"
}

cmd_up() {
    load_env
    mkdir -p "$STATE/uploads"
    start_postgres
    ensure_database "$DEV_DB"
    [ -f "$WASM_FILE" ] || build_wasm
    (cd "$ROOT/backend" && cargo build --locked --bin genuine-dev)
    # The API runs migrations and seeds the demo content and the admin login on boot.
    start_service backend "$API_PORT" "$ROOT/backend" "$ROOT/backend/target/debug/genuine-dev"
    if [ "${1:-}" = "--prod" ]; then
        (cd "$ROOT/frontend" && npm run build --silent)
        start_service web "$WEB_PORT" "$ROOT/frontend" npx next start --port "$WEB_PORT"
    else
        start_service web "$WEB_PORT" "$ROOT/frontend" npx next dev --port "$WEB_PORT"
    fi
    say "site http://localhost:$WEB_PORT  ·  api http://localhost:$API_PORT  ·  admin login admin / $ADMIN_PASSWORD"
}

cmd_down() {
    stop_service web
    stop_service backend
}

cmd_status() {
    postgres_running && say "postgres $PG_VERSION online" || say "postgres $PG_VERSION down"
    for name in backend web; do
        if pid_alive "$name"; then say "$name running (pid $(cat "$STATE/$name.pid"))"; else say "$name stopped"; fi
    done
    [ -f "$WASM_FILE" ] && say "renderer wasm built" || say "renderer wasm missing (scripts/sandbox.sh wasm)"
}

cmd_reset_db() {
    local name=${1:-$DEV_DB}
    case "$name" in "$DEV_DB" | "$SCRATCH_DB") ;; *) die "only $DEV_DB or $SCRATCH_DB can be reset" ;; esac
    pid_alive backend && die "stop the backend first (scripts/sandbox.sh down)"
    start_postgres
    psql_admin -d postgres -c "drop database if exists $name with (force)"
    psql_admin -d postgres -c "create database $name"
    say "$name recreated"
}

# The sandbox owner is the only "superuser" the app has (single-owner site); the login exists only because `env` sets
# ADMIN_PASSWORD for this sandbox, and a release build refuses to start without a real one from the host.
cmd_token() {
    # The token comes back only as the sign-in cookie (`owner=<token>; Path=/; ...`).
    curl -fsS -o /dev/null -D - -X POST "http://localhost:$API_PORT/api/auth/login" -H 'content-type: application/json' \
        -d "{\"passphrase\":\"$ADMIN_PASSWORD\"}" | sed -n 's/^set-cookie: [^=]*=\([^;]*\);.*/\1/Ip'
}

cmd_test() {
    load_env
    start_postgres
    (cd "$ROOT/backend" && cargo test --workspace --locked "$@")
}

case "${1:-}" in
    setup) shift; cmd_setup "$@" ;;
    up) shift; cmd_up "$@" ;;
    down) cmd_down ;;
    status) cmd_status ;;
    env) sandbox_env ;;
    wasm) build_wasm ;;
    reset-db) shift; cmd_reset_db "$@" ;;
    token) cmd_token ;;
    test) shift; cmd_test "$@" ;;
    *) sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
