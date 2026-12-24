#!/usr/bin/env bash
# Deploys genuine.dev (and the gateway Caddy it owns) on the production server. CI runs it over SSH once a commit
# on master has passed every check and its images are pushed; the CI key is restricted to deploy/ssh-deploy.sh.
#
#   deploy/deploy.sh <git-sha>     deploy that commit's images
#   deploy/deploy.sh latest        redeploy master's latest images
#
# FOLIO_FORWARD_ONLY=1 leaves the server alone when the commit is older than the release it is running. CI's deploys
# set it (deploy/ssh-deploy.sh), because an older run can finish after a newer one; a deliberate rollback does not.
# FOLIO_START_PATIENCE is how many seconds a new page server gets to start listening (180 unless set).
# BUILD_CACHE_KEEP is how much of Docker's build cache may stay (4GB unless set).
# FOLIO_SKIP_PULL=1 skips the registry pull because the images were built on this box (deploy/deploy-manual.sh).
#
# A registry token for ghcr.io may arrive on stdin (CI passes its short-lived GITHUB_TOKEN). It is used for the pull
# and then logged out, so nothing long-lived is stored on the server.
set -euo pipefail
cd "$(dirname "$0")/.."

# Everything is inside main so bash has parsed the whole script before `git reset` below can rewrite this file.
main() {
  local tag=${1:-latest}
  if ! [[ $tag =~ ^([0-9a-f]{7,40}|latest)$ ]]; then
    echo "deploy: bad tag '$tag'" >&2
    exit 2
  fi

  log() { echo "deploy: $*"; }
  local started_at; started_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  compose() { FOLIO_TAG=$1 docker compose -f docker-compose.prod.yml "${@:2}"; }

  # The runner (runnable code blocks) is opt-in: the owner adds COMPOSE_PROFILES=runner to `.env`.
  local services="backend frontend"
  if grep -qE '^COMPOSE_PROFILES=.*\brunner\b' .env 2>/dev/null; then services="$services runner"; fi

  local previous_commit previous_tag
  previous_commit=$(git rev-parse HEAD)
  previous_tag=$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' \
    "$(compose latest ps -q backend 2>/dev/null)" 2>/dev/null || true)
  # deploy-manual.sh moves the checkout to the new commit before it runs this script, so HEAD is then the commit
  # being deployed, not the one running. The Caddyfile and migration comparisons below (and a restore on failure) have
  # to start from what is running, which is the commit its backend image was built from.
  if [ -n "$previous_tag" ] && git cat-file -e "${previous_tag}^{commit}" 2>/dev/null; then
    previous_commit=$previous_tag
  fi

  # The compose file, Caddyfile and this script come from the checkout, so bring it to the deployed commit.
  git fetch -q origin master
  # CI looks for "deploy: superseded" to keep `latest` off images that never went live.
  if [ "${FOLIO_FORWARD_ONLY:-}" = 1 ] && is_older "$tag" "$previous_commit"; then
    log "superseded: ${tag:0:12} is older than the running ${previous_commit:0:12}, which already includes it"
    return 0
  fi
  log "updating the checkout to ${tag}"
  if [ "$tag" = latest ]; then git reset -q --hard origin/master; else git reset -q --hard "$tag"; fi

  local token=""
  if [ ! -t 0 ]; then token=$(cat); fi
  if [ -n "$token" ]; then
    echo "$token" | docker login ghcr.io -u genuinebnt --password-stdin >/dev/null
    trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
  fi

  # The gateway fronts every site on this box, so a broken Caddyfile must never reach it.
  if ! git diff --quiet "$previous_commit" HEAD -- gateway; then
    log "validating the new Caddyfile"
    if ! compose "$tag" run --rm --no-deps -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; then
      log "Caddyfile is invalid; restoring the previous checkout, nothing was replaced"
      git reset -q --hard "$previous_commit"
      report_deploy "$tag" "$started_at" false false
      exit 1
    fi
  fi

  # Before the pull and not only after a release that worked: a server too full for the new images could never make room for them.
  trim_build_cache
  prune_images "$tag" "$previous_tag" "$(cat backups/previous-release 2>/dev/null || true)"
  if [ "${FOLIO_SKIP_PULL:-}" = 1 ]; then
    log "using the images already on this box"
  else
    log "pulling images"
    compose "$tag" pull --quiet $services
  fi

  compose "$tag" up -d --wait postgres
  scripts/backup.sh "pre-${tag:0:12}"

  if ! release "$tag"; then
    fail_deploy "$tag" "$started_at" "$previous_commit" "$previous_tag"
  fi
  case "$services" in *runner*) pull_sandbox_images "$tag" ;; esac

  # Containers being healthy does not mean pages render; a build once passed every check while all posts returned 500.
  if ! smoke_test; then
    fail_deploy "$tag" "$started_at" "$previous_commit" "$previous_tag"
  fi

  # `just rollback` goes back to exactly this release rather than guessing from image ages.
  if [ -n "$previous_tag" ] && [ "$previous_tag" != "$tag" ]; then
    mkdir -p backups
    echo "$previous_tag" > backups/previous-release
  fi
  report_deploy "$tag" "$started_at" true false
  prune_images "$tag" "$previous_tag"
  report_disk || true
  log "done: $(compose "$tag" ps --format '{{.Service}} {{.Status}}' | tr '\n' ' ')"
}

# Puts a release in place of the running one without a moment in which nobody answers (docs/DEPLOY.md, "What a reader notices").
release() {
  local tag=$1
  replace_gateway "$tag" || return 1
  # On its own: replacing it together with the site made the site wait until it had stopped.
  case "$services" in
    *runner*)
      log "replacing the runner"
      compose "$tag" up -d --wait --wait-timeout 60 runner || return 1
      ;;
  esac
  # One API at a time: runs, schedules and mail belong to a single process. The gateway lets requests wait meanwhile.
  log "replacing the API"
  compose "$tag" up -d --no-deps --remove-orphans --wait --wait-timeout 180 backend || return 1
  replace_frontend "$tag"
}

# The gateway's container is only replaced when its own settings changed; a new Caddyfile is read by the running one, which keeps
# every open connection of every site on this box.
replace_gateway() {
  local tag=$1 before after
  before=$(compose "$tag" ps -q caddy)
  compose "$tag" up -d --no-deps caddy || return 1
  after=$(compose "$tag" ps -q caddy)
  [ "$before" = "$after" ] || return 0
  compose "$tag" exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
}

# Starts the new page server beside the old one and stops the old one once the new one answers. Both have the same name on the
# network, and a request that finds one of them not listening goes to the other.
replace_frontend() {
  local tag=$1 old new
  old=$(compose "$tag" ps -aq frontend)
  log "starting the new page server beside the old one ($(awk '/^MemAvailable:/ {print int($2 / 1024)}' /proc/meminfo) MB of memory free)"
  compose "$tag" up -d --no-deps --no-recreate --scale "frontend=$(($(wc -w <<<"$old") + 1))" frontend || return 1
  new=$(compose "$tag" ps -aq frontend | grep -vxF "${old:-none}")
  if ! shows_home "$new"; then
    log "the new page server never showed the home page; the old one stays"
    docker logs --tail 50 "$new" >&2 || true
    docker rm -f "$new" >/dev/null
    return 1
  fi
  [ -n "$old" ] || return 0
  log "stopping the old page server"
  # shellcheck disable=SC2086 # one id per word
  docker stop $old >/dev/null && docker rm $old >/dev/null
}

# Its health check says that it listens; a page made once also says that it works, and spares the first reader the slow first one.
# From the moment it listens readers reach it too, so one that cannot make the page gets three tries and no more.
shows_home() {
  local container=$1 deadline=$((SECONDS + ${FOLIO_START_PATIENCE:-180})) try
  until [ "$(docker inspect --format '{{.State.Health.Status}}' "$container")" = healthy ]; do
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep 0.5
  done
  for try in 1 2 3; do
    docker exec "$container" node -e \
      "fetch('http://127.0.0.1:3000/').then((page) => process.exit(page.ok ? 0 : 1), () => process.exit(1))" && return 0
    log "it did not show the home page (try $try of 3)"
  done
  return 1
}

# True when the first commit is a strict ancestor of the second.
is_older() {
  local wanted running
  wanted=$(git rev-parse -q --verify "$1^{commit}") || return 1
  running=$(git rev-parse -q --verify "$2^{commit}") || return 1
  [ "$wanted" != "$running" ] && git merge-base --is-ancestor "$wanted" "$running"
}

# Sandbox images are large (Rust and Go are several hundred MB), so they download in the background
# and a deploy never waits on them. Until one lands, the runner tells readers it is still being prepared.
pull_sandbox_images() {
  local tag=$1 images ours
  images=$(FOLIO_TAG=$tag docker compose -f docker-compose.prod.yml run --rm --no-deps -T runner images) || return 0
  # The site's own image of Rust tools may need the registry login, which ends with this script, so it is not left to
  # the background. Its tag never changes what it holds: once here it is not asked for again.
  ours=$(grep '^ghcr.io/genuinebnt/' <<<"$images" || true)
  if [ -n "$ours" ] && ! docker image inspect "$ours" >/dev/null 2>&1; then
    log "pulling the image of Rust tools"
    if docker pull -q "$ours" >/dev/null; then
      docker images "${ours%:*}" --format '{{.Repository}}:{{.Tag}}' | grep -vxF "$ours" | xargs -r docker rmi >/dev/null 2>&1 || true
    else
      log "could not pull $ours; clippy, rustfmt and Miri are not available until it is there"
    fi
  fi
  log "pulling sandbox images in the background"
  grep -v '^ghcr.io/genuinebnt/' <<<"$images" | nohup xargs -r -n1 docker pull -q >/dev/null 2>&1 &
}

site_url() { grep -E '^SITE_URL=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d "\"'" || true; }

# Fetches the pages that exercise the whole stack: the API's health, the home page and the newest post.
smoke_test() {
  local site; site=$(site_url)
  if [ -z "$site" ]; then
    log "SITE_URL is not set in .env; skipping the smoke test"
    return 0
  fi
  # The header lets it through while the site is closed for maintenance (gateway/Caddyfile).
  local ask=(curl -fsS -H "X-Deploy-Check: 1" --retry 5 --retry-delay 3 --retry-all-errors)
  local fetch=("${ask[@]}" -o /dev/null)
  local path
  for path in /healthz /; do
    "${fetch[@]}" "$site$path" || { log "smoke test failed on $path"; return 1; }
  done
  local post
  post=$("${ask[@]}" "$site/writing" |
    { grep -oE 'href="/writing/[a-z0-9-]+"' || true; } | head -1 | sed -E 's/href="(.*)"/\1/')
  if [ -n "$post" ] && ! "${fetch[@]}" "$site$post"; then
    log "smoke test failed on $post"
    return 1
  fi
  log "smoke test passed against $site"
}

# Tells the app how the deploy ended, for /status. Best effort: a deploy must not fail because the report could not
# be delivered (the API may be exactly what just broke).
report_deploy() {
  local tag=$1 started=$2 ok=$3 rolled_back=$4 sha
  sha=$(git rev-parse HEAD)
  [ "$tag" = latest ] || sha=$tag
  # shellcheck source=scripts/lib-ops.sh
  . scripts/lib-ops.sh
  load_ops_env
  ops_post /deploys "{\"sha\":\"${sha}\",\"started_at\":\"${started}\",\"finished_at\":\"$(iso_now)\",\"ok\":${ok},\"rolled_back\":${rolled_back}}" > /dev/null || true
}

# Rolls back when it is safe to, reports the outcome and ends the deploy as failed.
fail_deploy() {
  local tag=$1 started=$2 previous_commit=$3 previous_tag=$4 rolled_back=false
  if roll_back "$previous_commit" "$previous_tag"; then rolled_back=true; fi
  report_deploy "$tag" "$started" false "$rolled_back"
  exit 1
}

# The backend applies migrations on start, and an older binary refuses to start against a database that has a
# migration it doesn't know. So rolling back is only safe when this release added none; otherwise the pre-deploy
# backup is the way back, and that is a decision for a person. Returns non-zero when it did not roll back.
roll_back() {
  local previous_commit=$1 previous_tag=$2
  if [ -z "$previous_tag" ]; then
    log "new version is unhealthy and the previous tag is unknown; leaving it for a person (see docs/DEPLOY.md)"
    return 1
  fi
  if ! git diff --quiet "$previous_commit" HEAD -- backend/migrations; then
    log "new version is unhealthy and it added migrations; not rolling back automatically (see docs/DEPLOY.md)"
    return 1
  fi
  log "new version is unhealthy; rolling back to ${previous_tag}"
  git reset -q --hard "$previous_commit"
  release "$previous_tag"
}

# Keep the disk clean: dangling layers, and every image of this site but those of the releases named. The release just replaced
# is always among them, so a manual rollback (deploy/deploy-manual.sh rollback) has an image to start.
prune_images() {
  local keep=" latest $* " repo tag id
  docker image prune -f >/dev/null || log "could not remove dangling images (ignored)"
  for repo in ghcr.io/genuinebnt/genuine.dev-backend ghcr.io/genuinebnt/genuine.dev-frontend ghcr.io/genuinebnt/genuine.dev-runner; do
    docker images "$repo" --format '{{.Tag}} {{.ID}}' | while read -r tag id; do
      # Docker itself refuses to remove an image that a container uses.
      [[ $keep == *" $tag "* ]] || docker rmi "$id" >/dev/null 2>&1 || true
    done
  done
}

# Every build on this server, of any site, adds around 10 GB of layers that only make the next build quicker. Only the newest
# stay; no image, container or volume is touched, and a failure here never fails the deploy.
trim_build_cache() {
  docker builder prune -f --max-used-space "${BUILD_CACHE_KEEP:-4GB}" >/dev/null || log "could not trim the build cache (ignored)"
}

# What the disk is used for, so a filling one can be explained from the deploy's log. Sizes only: the log is public.
report_disk() {
  log "disk: $(df -h / | awk 'NR == 2 {print $3 " of " $2 " used (" $5 "), " $4 " free"}')"
  timeout 30 docker system df --format '{{.Type}}: {{.Size}}, {{.Reclaimable}} of it not in use' | sed 's/^/deploy: disk: /'
  log "disk: database $(timeout 10 docker compose -f docker-compose.prod.yml exec -T postgres \
    psql -U folio -d folio -Atc "select pg_size_pretty(pg_database_size('folio'))" </dev/null 2>/dev/null || echo unknown)"
  # A folder this user may not read in full is counted as far as it can be.
  { timeout 40 du -sh backups uploads "$HOME" /srv /opt /usr /var/log 2>/dev/null || true; } |
    while read -r size folder; do log "disk: ${folder} ${size}"; done
}

main "$@"
exit
