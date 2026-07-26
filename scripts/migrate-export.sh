#!/usr/bin/env bash
# Export everything needed to move this deployment to another server, as one
# tarball: the Postgres database, uploaded media, and the host .env secrets.
#
# The named `pgdata`/`caddy_*` volumes are NOT copied directly — the DB travels
# as a portable pg_dump, and Caddy re-obtains TLS certs on the new box. Run from
# anywhere inside the repo, with the prod stack running.
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.prod.yml"

[ -f .env ] || { echo "no .env in $(pwd) — run this in the deploy directory"; exit 1; }

ts=$(date +%Y%m%d-%H%M%S)
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

echo "▸ Dumping Postgres…"
$COMPOSE exec -T postgres pg_dump -U folio --clean --if-exists folio | gzip >"$work/db.sql.gz"

echo "▸ Archiving uploads…"
mkdir -p uploads
tar -czf "$work/uploads.tar.gz" -C uploads .

echo "▸ Bundling .env…"
cp .env "$work/env"

cat >"$work/MANIFEST.txt" <<EOF
genuine.dev migration bundle
created: $(date -u +%FT%TZ)
git:     $(git rev-parse --short HEAD 2>/dev/null || echo unknown)
host:    $(hostname)
files:   db.sql.gz  uploads.tar.gz  env
EOF

out="genuine-migration-${ts}.tar.gz"
tar -czf "$out" -C "$work" .
echo "✔ wrote ${out} ($(du -h "$out" | cut -f1))"
echo
echo "Next — on the NEW server, after running scripts/server-setup.sh and cloning the repo:"
echo "  scp this file over, then:  ./scripts/migrate-import.sh ${out}"
