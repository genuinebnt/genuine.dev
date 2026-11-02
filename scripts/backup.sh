#!/usr/bin/env bash
# Postgres backup into backups/ next to the compose file. Run nightly from cron and before every deploy
# (deploy/deploy.sh passes a label such as `pre-<sha>`). Keeps the newest 14 nightly copies plus the
# newest 8 weekly ones (the Sunday dump of each week); other labels keep the newest 14.
#
#   scripts/backup.sh [label]
#
# With OPS_TOKEN and SITE_URL in .env the outcome is reported to the app (Settings > Site, and a
# notification when a dump fails or runs long). `scripts/restore-check.sh` proves the dump restores.
# Offsite copies are not automated yet (ADR-082); copy backups/ off the box for real safety.
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib-ops.sh
. scripts/lib-ops.sh
load_ops_env

keep_daily=14
keep_weekly=8
label=${1:-nightly}
if ! [[ $label =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "backup: bad label '$label'" >&2
  exit 2
fi

mkdir -p backups
stamp=$(date +%Y%m%d-%H%M%S)
out="backups/${stamp}-${label}.sql.gz"
started=$(iso_now)

dump_error=""
if ! docker compose -f docker-compose.prod.yml exec -T postgres pg_dump -U folio folio \
  2>backups/.dump-stderr | gzip >"${out}.partial"; then
  dump_error=$(cat backups/.dump-stderr)
  [[ -n $dump_error ]] || dump_error="pg_dump exited with an error"
fi

if [[ -n $dump_error ]]; then
  rm -f "${out}.partial"
  bytes=0
  echo "backup: FAILED: ${dump_error}" >&2
else
  mv "${out}.partial" "$out"
  bytes=$(stat -c %s "$out")
  echo "backup: wrote ${out}"
fi

ok=true
error_json=null
if [[ -n $dump_error ]]; then
  ok=false
  error_json=$(printf '%s' "$dump_error" | json_escape)
fi
response=$(ops_post /backups "{\"kind\":\"${label%%-*}\",\"started_at\":\"${started}\",\"finished_at\":\"$(iso_now)\",\"bytes\":${bytes},\"ok\":${ok},\"error\":${error_json}}" || true)
if [[ -n $response && $ok == true ]]; then
  python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])' <<<"$response" >"${out}.run-id" || true
fi

# Names start with a sortable timestamp, so a reverse name sort is newest first.
# Nightly: newest $keep_daily, plus the newest $keep_weekly Sunday dumps. Other labels: newest $keep_daily.
prune() {
  local pattern=$1 keep=$2
  # shellcheck disable=SC2086
  printf '%s\n' $pattern 2>/dev/null | sort -r | tail -n +$((keep + 1)) | xargs -r -I{} sh -c 'rm -f "$1" "$1.run-id"' _ {}
}
if [[ $label == nightly ]]; then
  keep_weekly_files=$(for f in backups/*-nightly.sql.gz; do
    [[ -e $f ]] || continue
    day=${f#backups/}; day=${day%%-*}
    [[ $(date -d "$day" +%u) == 7 ]] && echo "$f"
  done | sort -r | head -n "$keep_weekly")
  for f in $(printf '%s\n' backups/*-nightly.sql.gz | sort -r | tail -n +$((keep_daily + 1))); do
    grep -qxF "$f" <<<"$keep_weekly_files" || rm -f "$f" "$f.run-id"
  done
else
  prune "backups/*-${label%%-*}*.sql.gz" "$keep_daily"
fi

[[ -z $dump_error ]]
