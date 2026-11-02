#!/usr/bin/env bash
# Proves a dump restores: loads it into a throwaway Postgres (the `restore-check` compose service, its own
# container with tmpfs storage, never the real database), runs sanity queries, reports pass or fail, and
# removes the container.
#
#   scripts/restore-check.sh [dump.sql.gz]     # defaults to the newest dump in backups/
#
# Checks: the dump decompresses and loads without a single SQL error; documents and users are not empty;
# the newest applied migration matches the newest migration file in this checkout.
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib-ops.sh
. scripts/lib-ops.sh
load_ops_env

compose=(docker compose -f docker-compose.prod.yml --profile restore-check)
dump=${1:-$(printf '%s\n' backups/*.sql.gz 2>/dev/null | sort -r | head -n 1)}
[[ -f $dump ]] || { echo "restore-check: no dump found" >&2; exit 2; }

cleanup() { "${compose[@]}" rm -sf restore-check >/dev/null 2>&1 || true; }
trap cleanup EXIT

query() { "${compose[@]}" exec -T restore-check psql -U folio -d folio -At -c "$1"; }

check() {
  gzip -t "$dump" || { echo "dump is not a valid gzip file"; return 1; }
  "${compose[@]}" up -d --wait restore-check >/dev/null 2>&1 || { echo "the throwaway database did not start"; return 1; }
  local restore_log
  restore_log=$(gunzip -c "$dump" | "${compose[@]}" exec -T restore-check \
    psql -U folio -d folio -v ON_ERROR_STOP=1 -q 2>&1 >/dev/null | head -n 5) \
    && [[ -z $restore_log ]] || { echo "restoring failed: ${restore_log:-gunzip or psql exited with an error}"; return 1; }
  [[ $(query "select count(*) from information_schema.tables where table_schema='public'") -gt 0 ]] \
    || { echo "no tables were restored (the dump is damaged or truncated)"; return 1; }
  [[ $(query "select count(*) from documents") -gt 0 ]] || { echo "documents is empty"; return 1; }
  [[ $(query "select count(*) from users") -gt 0 ]] || { echo "users is empty"; return 1; }
  local applied expected
  applied=$(query "select coalesce(max(version),0) from _sqlx_migrations")
  expected=$(ls backend/migrations/*.sql | sed 's#.*/\([0-9]*\)_.*#\1#' | sort -n | tail -n 1 | sed 's/^0*//')
  [[ $applied == "$expected" ]] || { echo "newest applied migration is $applied but this checkout has $expected"; return 1; }
}

if message=$(check 2>&1); then
  ok=true; error_json=null
  echo "restore-check: OK ($dump)"
else
  ok=false; error_json=$(printf '%s' "$message" | json_escape)
  echo "restore-check: FAILED ($dump): $message" >&2
fi

if [[ -f ${dump}.run-id ]]; then
  ops_post "/backups/$(cat "${dump}.run-id")/restore-check" "{\"ok\":${ok},\"error\":${error_json}}" >/dev/null || true
fi
[[ $ok == true ]]
