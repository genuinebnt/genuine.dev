#!/usr/bin/env bash
# Restore a bundle from migrate-export.sh onto THIS server. Run from inside the
# freshly-cloned repo. Order matters: Postgres comes up alone and the dump is
# restored into it *before* the backend starts (so the backend's own migrations
# never race the restore), then the full stack starts.
set -euo pipefail

bundle="${1:-}"
{ [ -n "$bundle" ] && [ -f "$bundle" ]; } || { echo "usage: $0 <genuine-migration-*.tar.gz>"; exit 1; }
bundle="$(cd "$(dirname "$bundle")" && pwd)/$(basename "$bundle")"

cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.prod.yml"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
tar -xzf "$bundle" -C "$work"

echo "▸ Restoring .env…"
[ -f .env ] && cp .env ".env.bak.$(date +%s)" && echo "  (existing .env backed up)"
cp "$work/env" .env

echo "▸ Restoring uploads…"
mkdir -p uploads
tar -xzf "$work/uploads.tar.gz" -C uploads
# distroless-nonroot uid the backend image runs as, so it can write new uploads.
chown -R 65532:65532 uploads 2>/dev/null || sudo chown -R 65532:65532 uploads || true

echo "▸ Starting Postgres…"
$COMPOSE up -d postgres
until $COMPOSE exec -T postgres pg_isready -U folio -d folio >/dev/null 2>&1; do
  echo "  waiting for postgres…"
  sleep 2
done

echo "▸ Restoring database…"
gunzip -c "$work/db.sql.gz" | $COMPOSE exec -T postgres psql -U folio -d folio -v ON_ERROR_STOP=1 -q >/dev/null

# Same path as every CI deploy: pull master's tested images and start them with healthchecks.
# Pulling needs `docker login ghcr.io` once on a new box (docs/DEPLOY.md).
echo "▸ Pulling + starting the full stack…"
deploy/deploy.sh latest

echo "✔ migration restored. Verify with:  $COMPOSE ps  &&  $COMPOSE logs -f backend"
