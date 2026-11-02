#!/usr/bin/env bash
# Runs the restore drill the app has queued, if any. A drill is queued by "Run a drill now" in Settings > Backup
# and automatically on the first of each month. Only the host can start a throwaway Postgres, so the app waits
# here for it; Settings > Backup shows the drill as "queued" until this claims it.
#
# Run every five minutes from cron on the VM:
#
#   */5 * * * * cd ~/genuine.dev && ./scripts/restore-drill.sh >> backups/backup.log 2>&1
#
# Needs OPS_TOKEN and SITE_URL in .env. It does the work of `scripts/restore-check.sh --drill <id>` on the
# newest dump in backups/ and reports every check to the app.
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib-ops.sh
. scripts/lib-ops.sh
load_ops_env
[[ -n ${OPS_TOKEN:-} && -n ${SITE_URL:-} ]] || exit 0

mkdir -p backups
exec 9>backups/.restore-drill.lock
flock -n 9 || exit 0

claimed=$(ops_post /restore-drills/claim '{}')
[[ -n $claimed ]] || exit 0
drill_id=$(python3 -I -c 'import json,sys; print(json.load(sys.stdin)["id"])' <<<"$claimed")
echo "restore-drill: claimed ${drill_id}"
scripts/restore-check.sh --drill "$drill_id" || true
