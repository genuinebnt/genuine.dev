#!/usr/bin/env bash
# Proves a dump restores: loads it into a throwaway Postgres (the `restore-check` compose service, its own
# container with tmpfs storage, never the real database), runs sanity queries, reports pass or fail, and
# removes the container.
#
#   scripts/restore-check.sh [dump.sql.gz]            # the newest dump in backups/ unless one is named
#   scripts/restore-check.sh --drill <id> [dump]      # a restore drill: also compares with the live database
#
# Every run checks: the dump decompresses and loads without a single SQL error; documents and users are not
# empty; the newest applied migration matches the newest migration file in this checkout.
#
# A drill (queued from Settings > Backup or monthly by the app, claimed by scripts/restore-drill.sh) adds the
# checks that prove the site could be rebuilt from this dump: no live document older than the dump is missing,
# every published document has rendered HTML, slugs are unique, and every /uploads/ file the published posts use
# is in uploads/. It reports each check and the live-against-restored row counts to the app, which shows them
# in Settings > Backup. Only reads from the live database.
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib-ops.sh
. scripts/lib-ops.sh
load_ops_env

drill_id=""
if [[ ${1:-} == --drill ]]; then
  drill_id=${2:?restore-check: --drill needs the drill id}
  shift 2
fi

compose=(docker compose -f docker-compose.prod.yml --profile restore-check)
dump=${1:-$(ls -1 backups/*.sql.gz 2>/dev/null | sort -r | head -n 1)}

scratch=$(mktemp -d)
checks_file=$scratch/checks.tsv
diff_file=$scratch/diff.tsv
: >"$checks_file" >"$diff_file"
cleanup() { "${compose[@]}" rm -sf restore-check >/dev/null 2>&1 || true; rm -rf "$scratch"; }
trap cleanup EXIT

query() { "${compose[@]}" exec -T restore-check psql -U folio -d folio -At -c "$1"; }
live_query() { docker compose -f docker-compose.prod.yml exec -T postgres psql -U folio -d folio -At -c "$1"; }

# record <name> <true|false> <detail>: one line of what a drill verified.
record() { printf '%s\t%s\t%s\n' "$1" "$2" "$3" >>"$checks_file"; }
# pass_or_fail <name> <passed detail> <failed detail> <ok: 0|1>
verdict() {
  if [[ $4 == 0 ]]; then record "$1" true "$2"; else record "$1" false "$3"; return 1; fi
}

load_dump() {
  [[ -f $dump ]] || { echo "no database dump found in backups/"; return 1; }
  gzip -t "$dump" || { echo "dump is not a valid gzip file"; return 1; }
  "${compose[@]}" up -d --wait restore-check >/dev/null 2>&1 || { echo "the throwaway database did not start"; return 1; }
  local restore_log
  restore_log=$(gunzip -c "$dump" | "${compose[@]}" exec -T restore-check \
    psql -U folio -d folio -v ON_ERROR_STOP=1 -q 2>&1 >/dev/null | head -n 5) \
    && [[ -z $restore_log ]] || { echo "restoring failed: ${restore_log:-gunzip or psql exited with an error}"; return 1; }
  record "The dump loads without an SQL error" true "$(basename "$dump")"
}

basic_checks() {
  local tables documents users applied expected
  tables=$(query "select count(*) from information_schema.tables where table_schema='public'")
  [[ $tables -gt 0 ]] || { echo "no tables were restored (the dump is damaged or truncated)"; return 1; }
  documents=$(query "select count(*) from documents")
  [[ $documents -gt 0 ]] || { echo "documents is empty"; return 1; }
  users=$(query "select count(*) from users")
  [[ $users -gt 0 ]] || { echo "users is empty"; return 1; }
  applied=$(query "select coalesce(max(version),0) from _sqlx_migrations")
  expected=$(ls backend/migrations/*.sql | sed 's#.*/\([0-9]*\)_.*#\1#' | sort -n | tail -n 1 | sed 's/^0*//')
  [[ $applied == "$expected" ]] || { echo "newest applied migration is $applied but this checkout has $expected"; return 1; }
  record "Documents and users restored" true "$documents documents, $users users, $tables tables"
}

# The dump's own time: when its file was written, which is when the dump finished.
dump_taken_at() { date -u -d "@$(stat -c %Y "$dump")" +%Y-%m-%dT%H:%M:%SZ; }

drill_checks() {
  local taken_at missing blank duplicates referenced absent=() name failed=0
  taken_at=$(dump_taken_at)

  missing=$(LC_ALL=C comm -23 \
    <(live_query "select slug from documents where origin = 'owner' and created_at <= '$taken_at'" | LC_ALL=C sort) \
    <(query "select slug from documents" | LC_ALL=C sort) | tr '\n' ' ')
  verdict "No live document is missing from the dump" "nothing written before the dump is absent" \
    "documents written before the dump are absent from it: ${missing:0:200}" "$([[ -z $missing ]]; echo $?)" || failed=1

  blank=$(query "select count(*) from documents where status = 'published' and btrim(body_markdown) <> '' and btrim(body_html) = ''")
  verdict "Every published document has rendered HTML" "$(query "select count(*) from documents where status = 'published'") published documents" \
    "$blank published documents have no rendered HTML" "$([[ $blank == 0 ]]; echo $?)" || failed=1

  duplicates=$(query "select count(*) - count(distinct slug) from documents")
  verdict "Slugs are unique" "no slug is used twice" "$duplicates slugs are used more than once" "$([[ $duplicates == 0 ]]; echo $?)" || failed=1

  referenced=$(query "select body_markdown || ' ' || coalesce(cover_image, '') from documents where status = 'published'" \
    | grep -o '/uploads/[A-Za-z0-9._-]*' | sort -u || true)
  while IFS= read -r path; do
    [[ -n $path ]] || continue
    name=${path#/uploads/}
    if [[ -z $name || $name == .* || $name == *..* || ! -f uploads/$name ]]; then absent+=("$name"); fi
  done <<<"$referenced"
  verdict "Every image the posts use exists" "$(grep -c . <<<"$referenced" || true) referenced uploads found" \
    "${#absent[@]} referenced uploads are not in uploads/: $(printf '%s ' "${absent[@]:0:5}")" "$([[ ${#absent[@]} == 0 ]]; echo $?)" || failed=1

  LC_ALL=C join -t $'\t' -a1 -a2 -e0 -o 0,1.2,2.2 \
    <(live_query "select kind || E'\t' || count(*) from documents where origin = 'owner' group by kind" | LC_ALL=C sort) \
    <(query "select kind || E'\t' || count(*) from documents where origin = 'owner' group by kind" | LC_ALL=C sort) >"$diff_file" || true
  return $failed
}

if message=$(load_dump 2>&1) && message=$(basic_checks 2>&1); then
  ok=true
else
  ok=false
  record "The dump restores" false "$message"
fi
if [[ $ok == true && -n $drill_id ]]; then
  drill_checks || ok=false
  [[ $ok == true ]] || message="a restore drill check failed"
fi

if [[ $ok == true ]]; then
  error_json=null
  echo "restore-check: OK ($dump)"
else
  error_json=$(printf '%s' "$message" | json_escape)
  echo "restore-check: FAILED ($dump): $message" >&2
fi

if [[ -n $drill_id ]]; then
  # A failed check carries its own reason; `error` is only for a drill that could not check at all.
  body=$(python3 -I - "$checks_file" "$diff_file" "$dump" "$(dump_taken_at 2>/dev/null || true)" <<'PY'
import json, sys
checks_path, diff_path, dump, taken_at = sys.argv[1:5]
def rows(path):
    with open(path) as handle:
        return [line.rstrip("\n").split("\t") for line in handle if line.strip()]
body = {
    "backup_ref": dump.rsplit("/", 1)[-1] if dump else None,
    "backup_taken_at": taken_at or None,
    "checks": [{"name": n, "ok": ok == "true", "detail": d[:400]} for n, ok, d in rows(checks_path)],
    "diff": [{"label": k, "live": int(a), "restored": int(b)} for k, a, b in rows(diff_path)],
}
print(json.dumps(body))
PY
  )
  ops_post "/restore-drills/${drill_id}/result" "$body" >/dev/null || true
elif [[ -f ${dump}.run-id ]]; then
  ops_post "/backups/$(cat "${dump}.run-id")/restore-check" "{\"ok\":${ok},\"error\":${error_json}}" >/dev/null || true
fi
[[ $ok == true ]]
