#!/usr/bin/env bash
# Re-pulls the sandbox images the running runner uses, so tag rebuilds (security fixes) land and a run never waits on
# a download. The runner has no internet by design, so this runs on the host (ops/sandbox-images.timer).
# The site's own image of Rust tools is left out: its tag names one nightly, and a deploy brings it.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose -f docker-compose.prod.yml exec -T runner runner images |
  grep -v '^ghcr.io/genuinebnt/' | xargs -r -n1 docker pull -q
