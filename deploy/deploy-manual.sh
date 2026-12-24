#!/usr/bin/env bash
# Builds master on this box and deploys it without GitHub Actions or the registry. Run it on the VM, in the
# checkout (~/genuine.dev), as the deploy user; nothing is pushed anywhere and no secret is printed.
#
#   deploy/deploy-manual.sh               deploy origin/master
#   deploy/deploy-manual.sh <git-sha>     deploy that commit
#   deploy/deploy-manual.sh rollback      go back to the release before the current one
#
# It refuses to start when the box is short of memory for the build, refuses a release whose migrations could lose data
# (scripts/check-migrations.py), builds the images with the same
# Dockerfiles and tags CI uses, then hands over to deploy/deploy.sh, which backs up the database, applies migrations
# (the backend runs them on start), restarts the stack and rolls back on its own if the new version never becomes
# healthy. The Rust builds use one core so the other sites on the box keep one; DEPLOY_BUILD_JOBS in `.env` raises it.
set -euo pipefail
cd "$(dirname "$0")/.."

prefix=ghcr.io/genuinebnt/genuine.dev
log() { echo "deploy-manual: $*"; }

env_value() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | tr -d "\"'" || true; }

# The app's own compile peaks near 4 GB whatever the optimiser settings (measured 2026-12-22). Started with less free
# than this it starves the other sites on the box or ends with the compiler killed.
need_mb=5000

check_memory() {
  local free_mb
  free_mb=$(awk '/^(MemAvailable|SwapFree):/ {kb += $2} END {print int(kb / 1024)}' "${MEMINFO:-/proc/meminfo}")
  [ "$free_mb" -ge "$need_mb" ] && return 0
  echo "deploy-manual: not building: ${free_mb} MB of memory and swap is free and the build needs about ${need_mb} MB." \
    "Add swap first (docs/DEPLOY.md, \"Memory for a build\")." >&2
  return 1
}

# The commit the running backend was built from; nothing on a box that has never run it.
running_commit() {
  local container
  container=$(FOLIO_TAG=latest docker compose -f docker-compose.prod.yml ps -q backend 2>/dev/null || true)
  [ -n "$container" ] || return 0
  docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$container" 2>/dev/null || true
}

# Run with the checkout already at the new commit. Migrations are applied when the backend starts, so this has to
# pass before anything is built.
check_migrations() {
  local base=$1
  if [ -z "$base" ] || ! git cat-file -e "${base}^{commit}" 2>/dev/null; then
    log "no running release to compare migrations with"
    return 0
  fi
  python3 scripts/check-migrations.py "$base"
}

build_images() {
  local sha=$1 site jobs; site=$(env_value SITE_URL); jobs=$(env_value DEPLOY_BUILD_JOBS)
  [ -n "$site" ] || { echo "deploy-manual: SITE_URL missing from .env (the frontend inlines it at build time)" >&2; exit 1; }
  local label="org.opencontainers.image.revision=$sha"
  local rust_args=(--label "$label" --build-arg "BUILD_SHA=$sha" --build-arg "CARGO_BUILD_JOBS=${jobs:-1}")
  log "building the backend image"
  docker build -q -t "$prefix-backend:$sha" "${rust_args[@]}" backend >/dev/null
  log "building the frontend image"
  docker build -q -t "$prefix-frontend:$sha" --label "$label" \
    --build-arg "NEXT_PUBLIC_SITE_URL=$site" --build-arg "BUILD_SHA=$sha" frontend >/dev/null
  if grep -qE '^COMPOSE_PROFILES=.*\brunner\b' .env 2>/dev/null; then
    log "building the runner image"
    docker build -q -t "$prefix-runner:$sha" "${rust_args[@]}" -f backend/Dockerfile.runner backend >/dev/null
    local tools; tools=$(scripts/rust-tools-image.sh)
    if ! docker image inspect "$tools" >/dev/null 2>&1; then
      log "building the image of Rust tools"
      docker build -q -t "$tools" -f backend/Dockerfile.rust-tools backend >/dev/null
    fi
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
  check_memory
  previous=$(git rev-parse HEAD)
  running=$(running_commit)
  git reset -q --hard "$sha"
  if ! check_migrations "${running:-$previous}"; then
    git reset -q --hard "$previous"
    echo "deploy-manual: not deploying ${sha:0:12}: its migrations could lose data (above)" >&2
    exit 1
  fi
  build_images "$sha"
  # A build can take an hour. If CI deployed meanwhile, deploy.sh must not put this older commit over that release.
  if [ "$(running_commit)" != "$running" ]; then export FOLIO_FORWARD_ONLY=1; fi
fi
FOLIO_SKIP_PULL=1 deploy/deploy.sh "$sha"
log "done: ${sha:0:12}"
trim_build_cache
