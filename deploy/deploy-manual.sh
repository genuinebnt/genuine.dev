#!/usr/bin/env bash
# Builds master on this box and deploys it without GitHub Actions or the registry. Run it on the VM, in the
# checkout (~/genuine.dev), as the deploy user; nothing is pushed anywhere and no secret is printed.
#
#   deploy/deploy-manual.sh               deploy origin/master
#   deploy/deploy-manual.sh <git-sha>     deploy that commit
#   deploy/deploy-manual.sh rollback      go back to the release before the current one
#
# It builds the images with the same Dockerfiles and tags CI uses, then hands over to deploy/deploy.sh, which backs
# up the database, applies migrations (the backend runs them on start), restarts the stack and rolls back on its own
# if the new version never becomes healthy.
set -euo pipefail
cd "$(dirname "$0")/.."

prefix=ghcr.io/genuinebnt/genuine.dev
log() { echo "deploy-manual: $*"; }

site_url() { grep -E '^SITE_URL=' .env | head -1 | cut -d= -f2- | tr -d "\"'"; }

smoke_test() {
  local site; site=$(site_url)
  [ -n "$site" ] || { log "SITE_URL is not set in .env; skipping the smoke test"; return; }
  for path in /healthz /; do
    curl -fsS -o /dev/null --retry 5 --retry-delay 3 --retry-all-errors "$site$path"
  done
  local post
  post=$(curl -fsS --retry 5 --retry-delay 3 --retry-all-errors "$site/writing" \
    | { grep -oE 'href="/writing/[a-z0-9-]+"' || true; } | head -1 | sed -E 's/href="(.*)"/\1/')
  if [ -n "$post" ]; then curl -fsS -o /dev/null --retry 5 --retry-delay 3 --retry-all-errors "$site$post"; fi
  log "smoke test passed against $site"
}

build_images() {
  local sha=$1 site; site=$(site_url)
  [ -n "$site" ] || { echo "deploy-manual: SITE_URL missing from .env (the frontend inlines it at build time)" >&2; exit 1; }
  local label="org.opencontainers.image.revision=$sha"
  log "building the backend image"
  docker build -q -t "$prefix-backend:$sha" --label "$label" --build-arg "BUILD_SHA=$sha" backend >/dev/null
  log "building the frontend image"
  docker build -q -t "$prefix-frontend:$sha" --label "$label" \
    --build-arg "NEXT_PUBLIC_SITE_URL=$site" --build-arg "BUILD_SHA=$sha" frontend >/dev/null
  if grep -qE '^COMPOSE_PROFILES=.*\brunner\b' .env 2>/dev/null; then
    log "building the runner image"
    docker build -q -t "$prefix-runner:$sha" --label "$label" --build-arg "BUILD_SHA=$sha" \
      -f backend/Dockerfile.runner backend >/dev/null
  fi
}

# The newest backend image that is not the one running now.
previous_release() {
  local running; running=$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' \
    "$(docker compose -f docker-compose.prod.yml ps -q backend)" 2>/dev/null || true)
  docker images "$prefix-backend" --format '{{.CreatedAt}}|{{.Tag}}' | sort -r | cut -d'|' -f2 \
    | grep -E '^[0-9a-f]{40}$' | grep -vx "$running" | head -1
}

case "${1:-master}" in
  rollback)
    sha=$(previous_release)
    [ -n "$sha" ] || { echo "deploy-manual: no earlier release is stored on this box" >&2; exit 1; }
    log "rolling back to ${sha:0:12}. If the newer release added a migration, the older backend will refuse to"
    log "start; restore the pre-deploy backup instead (docs/DEPLOY.md, Keeping data safe)."
    ;;
  master)
    git fetch -q origin master
    sha=$(git rev-parse origin/master)
    ;;
  *)
    git fetch -q origin master
    sha=$(git rev-parse "$1^{commit}")
    ;;
esac

if [ "${1:-master}" != rollback ]; then
  git reset -q --hard "$sha"
  build_images "$sha"
fi
FOLIO_SKIP_PULL=1 deploy/deploy.sh "$sha"
smoke_test
log "live: ${sha:0:12}"
