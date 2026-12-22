#!/usr/bin/env bash
# Installs (or repairs) the deploy agent behind Settings -> Deploy. Run it on the VM from the checkout, either as the
# deploy user with passwordless sudo, or as root (the deploy user of a key-only box has no sudo password). Safe to
# run again: it keeps an existing token, rewrites the unit, restarts the service and only restarts the API, on the
# image it is already running, when the API does not have the token yet. Nothing is built.
#
#   as the deploy user:  cd ~/genuine.dev && git pull --ff-only origin master && scripts/install-deploy-agent.sh
#   as root:             cd /home/deploy/genuine.dev && runuser -u deploy -- git pull --ff-only origin master && scripts/install-deploy-agent.sh
#
# Details and the manual steps this replaces: docs/DEPLOY.md, "Deploy from the admin UI".
set -euo pipefail
cd "$(dirname "$0")/.."

repo_dir=$PWD
service=genuine-deploy-agent
env_file=/etc/genuine-deploy-agent.env
socket=/run/genuine-deploy-agent/agent.sock

log() { echo "install-deploy-agent: $*"; }
die() { echo "install-deploy-agent: $*" >&2; exit 1; }

# The agent must run as the user that owns the checkout, whoever starts this script.
run_user=$(stat -c %U .)
if [[ $EUID -eq 0 ]]; then
  as_root=()
  as_run_user=(runuser -u "$run_user" --)
else
  [[ $(id -un) == "$run_user" ]] || die "run it as $run_user (the owner of this checkout) or as root"
  sudo -n true 2>/dev/null ||
    die "this user has no passwordless sudo. Log in as root over SSH and run: cd $PWD && runuser -u $run_user -- git pull --ff-only origin master && scripts/install-deploy-agent.sh"
  as_root=(sudo)
  as_run_user=()
fi
for tool in python3 git docker openssl systemctl curl; do
  command -v "$tool" >/dev/null || die "$tool is required and not installed"
done
[[ -f ops/deploy-agent.service && -f deploy/agent/deploy_agent.py ]] ||
  die "the agent files are missing; run: git pull --ff-only origin master"
python3 -c 'import sys; sys.exit(sys.version_info < (3, 8))' || die "python 3.8 or newer is required"
[[ -f .env ]] || die ".env not found in $repo_dir; run this from the production checkout"

# Every deploy starts with a fetch. Say now whether that keeps working once the repository is private.
check_private_access() {
  local url host reply
  url=$("${as_run_user[@]}" git remote get-url origin)
  case $url in
    http://* | https://*) reply="" ;;
    ssh://*) host=${url#ssh://}; host=${host%%/*} ;;
    *) host=${url%%:*} ;;
  esac
  [[ -z ${host:-} ]] || reply=$("${as_run_user[@]}" ssh -T -o BatchMode=yes "$host" 2>&1 || true)
  if [[ $reply == *genuinebnt* ]]; then
    log "private repository: ok, this checkout reads GitHub with a key"
  else
    log "private repository: NOT ready. origin is $url and no key for it answered, so deploys would fail once the"
    log "repository is private. Add a read-only deploy key first (docs/DEPLOY.md, \"Reading a private repository\")."
  fi
}
check_private_access

# One token, shared by the agent (root-owned file) and the API (.env). Reuse it so a rerun never breaks a live pair.
token=$("${as_root[@]}" sed -n 's/^DEPLOY_AGENT_TOKEN=//p' "$env_file" 2>/dev/null | head -1 || true)
if [[ ${#token} -lt 32 ]]; then
  token=$(openssl rand -hex 32)
  log "generated a new token"
fi
printf 'DEPLOY_AGENT_TOKEN=%s\n' "$token" | "${as_root[@]}" install -m 600 -o root -g root /dev/stdin "$env_file"

env_token=$(sed -n 's/^DEPLOY_AGENT_TOKEN=//p' .env | head -1 | tr -d "\"'")
if [[ $env_token != "$token" ]]; then
  # Rewrite the line in place so the token appears once; nothing is printed.
  "${as_run_user[@]}" sed -i '/^DEPLOY_AGENT_TOKEN=/d' .env
  printf 'DEPLOY_AGENT_TOKEN=%s\n' "$token" | "${as_run_user[@]}" tee -a .env >/dev/null
  log "wrote the token to .env"
fi

# The shipped unit assumes /home/deploy/genuine.dev; fit it to this checkout and user.
sed -e "s#/home/deploy/genuine.dev#$repo_dir#g" -e "s#^User=deploy#User=$run_user#" ops/deploy-agent.service |
  "${as_root[@]}" install -m 644 /dev/stdin "/etc/systemd/system/$service.service"
"${as_root[@]}" systemctl daemon-reload
"${as_root[@]}" systemctl enable "$service" >/dev/null 2>&1
"${as_root[@]}" systemctl restart "$service"

for _ in $(seq 1 20); do
  [[ -S $socket ]] && break
  sleep 0.5
done
state=$("${as_root[@]}" curl -fsS --max-time 10 --unix-socket "$socket" -H "Authorization: Bearer $token" http://agent/v1/state) ||
  die "the agent did not answer on $socket; see: sudo journalctl -u $service -n 50"
python3 -c 'import json,sys; json.load(sys.stdin)' <<<"$state" || die "the agent answered something that is not JSON"
log "the agent answers on $socket"

# The API only learns the token and the socket mount when its container is recreated. The image it is running is
# enough for that, so nothing is built and no other service is touched.
compose=(docker compose -f docker-compose.prod.yml)
api_token=$(FOLIO_TAG=latest "${as_run_user[@]}" "${compose[@]}" exec -T backend printenv DEPLOY_AGENT_TOKEN 2>/dev/null || true)
if [[ $api_token == "$token" ]]; then
  log "the API already has the token"
else
  container=$(FOLIO_TAG=latest "${as_run_user[@]}" "${compose[@]}" ps -q backend)
  [[ -n $container ]] || die "the API is not running; deploy the site first, then run this again"
  image=$("${as_run_user[@]}" docker inspect --format '{{.Config.Image}}' "$container")
  log "restarting the API so it gets the token and the socket (a few seconds, nothing is built)"
  FOLIO_TAG=${image##*:} "${as_run_user[@]}" "${compose[@]}" up -d --no-deps --wait --wait-timeout 180 backend
fi
log "done. Open Settings -> Deploy: the pill says \"agent ready\"."
