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

# Every build adds around 10 GB of layer cache, which filled the 38 GB disk within two deploys. After a deploy that
# worked, keep only the newest slice (BUILD_CACHE_KEEP, default 4GB) so the next build is still quick. Images are not
# touched, so the previous release stays for `rollback`, and a failure here never fails the deploy.
trim_build_cache() {
  local before after
  before=$(df -h / | awk 'NR==2 {print $4}')
  if docker builder prune -f --keep-storage "${BUILD_CACHE_KEEP:-4GB}" >/dev/null 2>&1; then
    after=$(df -h / | awk 'NR==2 {print $4}')
    log "build cache trimmed: ${before} free before, ${after} after"
  else
    log "could not trim the build cache (ignored)"
  fi
}

case "${1:-master}" in
  rollback)
    # deploy.sh records the release it replaced; the images are still on the box unless pruned by hand.
    sha=$(cat backups/previous-release 2>/dev/null || true)
    [ -n "$sha" ] || { echo "deploy-manual: no earlier release is recorded on this box" >&2; exit 1; }
    docker image inspect "$prefix-backend:$sha" >/dev/null 2>&1 ||
      { echo "deploy-manual: the images for ${sha:0:12} are no longer on this box" >&2; exit 1; }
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
log "live: ${sha:0:12}"
trim_build_cache
