#!/usr/bin/env bash
# Checks the public site and reports the result to the app, for the uptime figures and incidents on /status.
# Run every minute from cron on the VM:
#
#   * * * * * cd ~/genuine.dev && ./scripts/probe.sh >> backups/probe.log 2>&1
#
# It runs outside the app on purpose: the app cannot record that it is down. When the report itself cannot be
# delivered (the very outage being measured), the check waits in backups/probe-queue.jsonl and goes out with the
# next one, so a one-minute outage still shows up afterwards. Needs OPS_TOKEN and SITE_URL in .env.
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib-ops.sh
. scripts/lib-ops.sh
load_ops_env
[[ -n ${OPS_TOKEN:-} && -n ${SITE_URL:-} ]] || exit 0

queue=backups/probe-queue.jsonl
max_queued=5000
mkdir -p backups
exec 9>backups/.probe.lock
flock -n 9 || exit 0

site=${SITE_URL%/}
at=$(iso_now)
# The home page proves the frontend, /healthz proves the API and its database.
home=$(curl -s -o /dev/null --max-time 10 -w '%{http_code} %{time_total}' "$site/" || true)
health=$(curl -s -o /dev/null --max-time 10 -w '%{http_code}' "$site/healthz" || true)
home_code=${home%% *}
ok=false
latency=null
if [[ $home_code =~ ^2 && $health =~ ^2 ]]; then
  ok=true
  latency=$(awk -v seconds="${home##* }" 'BEGIN { printf "%d", seconds * 1000 }')
fi
echo "{\"at\":\"${at}\",\"ok\":${ok},\"latency_ms\":${latency}}" >> "$queue"
tail -n "$max_queued" "$queue" > "$queue.tmp" && mv "$queue.tmp" "$queue"

# An unreachable site and an unreachable report look the same from here; the queue covers both.
if python3 -c 'import json,sys; print(json.dumps([json.loads(l) for l in sys.stdin if l.strip()]))' < "$queue" |
  curl -fsS --max-time 20 -X POST "$site/api/ops/probes" \
    -H "Authorization: Bearer ${OPS_TOKEN}" -H 'Content-Type: application/json' --data @- > /dev/null; then
  : > "$queue"
fi
