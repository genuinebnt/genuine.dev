#!/usr/bin/env bash
# Every UI check of docs/UI-GUIDELINES.md, locally, in one command: `just check-ui` or `scripts/check-ui.sh`.
# It needs no CI. The layout check drives the site: it uses the one on :3107 (or UI_BASE), and in a sandbox
# starts a production build itself and stops it afterwards.
#
#   scripts/check-ui.sh [base-rev]          base-rev is what "new lines" are measured against (default origin/master)
#   UI_BASE=http://localhost:3000 UI_API=http://localhost:3001 PARITY_PASSPHRASE=… scripts/check-ui.sh
set -uo pipefail
cd "$(dirname "$0")/.."
base=${1:-origin/master}
failed=()
started=0

run() {
    local name=$1
    shift
    printf '\n▶ %s\n' "$name"
    "$@" || failed+=("$name")
}

stop_started() {
    if ((started)); then scripts/sandbox.sh down; fi
}
trap stop_started EXIT

run "Lint: TypeScript and CSS" npm --prefix frontend run -s lint
run "Logical CSS properties" python3 scripts/check-logical-css.py "$base"
run "Motion durations" python3 scripts/check-motion-durations.py "$base"
run "Old-design code" npm --prefix frontend run -s parity:legacy
run "Every page is in the layout check" npm --prefix frontend test -s -- lib/layoutScreens.test.ts

site=${UI_BASE:-http://localhost:3107}
if ! curl -fsS -o /dev/null "$site" 2>/dev/null && [[ -z ${UI_BASE:-} ]] && command -v apt-get >/dev/null; then
    started=1
    scripts/sandbox.sh up --prod || failed+=("Start the site")
fi
if curl -fsS -o /dev/null "$site"; then
    if command -v apt-get >/dev/null && [[ -z ${UI_BASE:-} ]]; then eval "$(scripts/sandbox.sh env)"; fi
    run "Layout detectors still catch the known bugs" node frontend/parity/review/selftest.mjs
    run "Layout of every page and panel" node frontend/parity/review/gate.mjs --base "$site" ${UI_API:+--api "$UI_API"}
    run "Layout of what opens on a press" node frontend/parity/review/explore.mjs --base "$site" ${UI_API:+--api "$UI_API"}
else
    failed+=("Layout (no site at $site: start it, e.g. \`just dev\`, and set UI_BASE)")
fi

if ((${#failed[@]})); then
    printf '\nFailed:\n'
    printf '  %s\n' "${failed[@]}"
    exit 1
fi
printf '\nAll UI checks passed.\n'
