#!/usr/bin/env bash
# Installs (or repairs) the deploy agent behind Settings -> Deploy. Run it on the VM, in the checkout, as the deploy
# user (it uses sudo for the root-owned parts). Safe to run again: it keeps an existing token, rewrites the unit,
# restarts the service and only redeploys when the running API does not have the token yet.
#
#   cd ~/genuine.dev && git pull --ff-only origin master && scripts/install-deploy-agent.sh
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

[[ $EUID -ne 0 ]] || die "run it as the deploy user, not root (the agent must run as the user that owns this checkout)"
for tool in python3 git docker openssl sudo systemctl curl; do
  command -v "$tool" >/dev/null || die "$tool is required and not installed"
done
[[ -f ops/deploy-agent.service && -f deploy/agent/deploy_agent.py ]] ||
  die "the agent files are missing; run: git pull --ff-only origin master"
python3 -c 'import sys; sys.exit(sys.version_info < (3, 8))' || die "python 3.8 or newer is required"
[[ -f .env ]] || die ".env not found in $repo_dir; run this from the production checkout"
sudo -v

# One token, shared by the agent (root-owned file) and the API (.env). Reuse it so a rerun never breaks a live pair.
token=$(sudo sed -n 's/^DEPLOY_AGENT_TOKEN=//p' "$env_file" 2>/dev/null | head -1 || true)
if [[ ${#token} -lt 32 ]]; then
  token=$(openssl rand -hex 32)
  log "generated a new token"
fi
printf 'DEPLOY_AGENT_TOKEN=%s\n' "$token" | sudo install -m 600 -o root -g root /dev/stdin "$env_file"

env_token=$(sed -n 's/^DEPLOY_AGENT_TOKEN=//p' .env | head -1 | tr -d "\"'")
if [[ $env_token != "$token" ]]; then
  # Rewrite the line in place so the token appears once; nothing is printed.
  sed -i '/^DEPLOY_AGENT_TOKEN=/d' .env
  printf 'DEPLOY_AGENT_TOKEN=%s\n' "$token" >> .env
  log "wrote the token to .env"
fi

# The shipped unit assumes /home/deploy/genuine.dev; fit it to this checkout and user.
sed -e "s#/home/deploy/genuine.dev#$repo_dir#g" -e "s#^User=deploy#User=$(id -un)#" ops/deploy-agent.service |
  sudo install -m 644 /dev/stdin "/etc/systemd/system/$service.service"
sudo systemctl daemon-reload
sudo systemctl enable "$service" >/dev/null 2>&1
sudo systemctl restart "$service"

for _ in $(seq 1 20); do
  [[ -S $socket ]] && break
  sleep 0.5
done
state=$(sudo curl -fsS --max-time 10 --unix-socket "$socket" -H "Authorization: Bearer $token" http://agent/v1/state) ||
  die "the agent did not answer on $socket; see: sudo journalctl -u $service -n 50"
python3 -c 'import json,sys; json.load(sys.stdin)' <<<"$state" || die "the agent answered something that is not JSON"
log "the agent answers on $socket"

# The API only learns the token and the socket mount when its container is recreated.
api_token=$(FOLIO_TAG=latest docker compose -f docker-compose.prod.yml exec -T backend printenv DEPLOY_AGENT_TOKEN 2>/dev/null || true)
if [[ $api_token == "$token" ]]; then
  log "the API already has the token; nothing to redeploy"
else
  log "redeploying so the API gets the token and the socket (this builds the images; a few minutes)"
  deploy/deploy-manual.sh
fi
log "done. Open Settings -> Deploy: the pill says \"agent ready\"."
