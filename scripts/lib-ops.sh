# Shared by backup.sh and restore-check.sh: loads .env and reports to the app's ops endpoint.
# Reporting is best effort. A backup that ran must not be reported as failed because the API was down.

load_ops_env() {
  if [[ -f .env ]]; then
    set -a
    # shellcheck disable=SC1091
    . ./.env
    set +a
  fi
}

# ops_post <path> <json>; prints the response body, nothing when OPS_TOKEN or SITE_URL is unset.
ops_post() {
  [[ -n ${OPS_TOKEN:-} && -n ${SITE_URL:-} ]] || return 0
  curl -fsS --max-time 20 -X POST "${SITE_URL%/}/api/ops$1" \
    -H "Authorization: Bearer ${OPS_TOKEN}" -H 'Content-Type: application/json' \
    --data "$2" || echo "ops: could not report to ${SITE_URL}" >&2
}

# Escapes a message for embedding in a JSON string.
json_escape() {
  python3 -c 'import json,sys; print(json.dumps(sys.stdin.read().strip()[:500]))'
}

iso_now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
