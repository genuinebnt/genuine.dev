#!/usr/bin/env bash
# Postgres backup into backups/ next to the compose file. Run nightly from cron and before every deploy
# (deploy/deploy.sh passes a label such as `pre-<sha>`). Keeps the newest 14 local copies.
#
#   scripts/backup.sh [label]
#
# Offsite copies are not automated yet (docs/ROADMAP.md); copy backups/ off the box for real safety.
set -euo pipefail
cd "$(dirname "$0")/.."

keep=14
label=${1:-nightly}
if ! [[ $label =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "backup: bad label '$label'" >&2
  exit 2
fi

mkdir -p backups
out="backups/$(date +%Y%m%d-%H%M%S)-${label}.sql.gz"
docker compose -f docker-compose.prod.yml exec -T postgres pg_dump -U folio folio | gzip >"${out}.partial"
mv "${out}.partial" "$out"
echo "backup: wrote ${out}"

# Names start with a sortable timestamp, so a reverse name sort is newest first; everything past $keep goes.
printf '%s\n' backups/*.sql.gz | sort -r | tail -n +$((keep + 1)) | xargs -r rm -f
