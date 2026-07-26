#!/usr/bin/env bash
# Bootstrap a fresh Ubuntu server to run the genuine.dev Docker Compose stack:
# Docker Engine + compose plugin, a host firewall (22/80/443), a swapfile, and
# unattended security upgrades. Idempotent — safe to re-run. Run as root/sudo.
#
# After this: clone the repo, then either `just prod-up` (fresh install) or
# `scripts/migrate-import.sh <bundle>` (moving an existing deployment).
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run as root (e.g. sudo $0)"; exit 1; }

export DEBIAN_FRONTEND=noninteractive

echo "▸ Base packages…"
apt-get update -y
apt-get install -y ca-certificates curl git ufw unattended-upgrades

echo "▸ Docker Engine + compose plugin…"
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${VERSION_CODENAME}") stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker

echo "▸ just (task runner for the prod-* recipes)…"
# Optional convenience — the scripts + `docker compose` work without it, but the
# documented workflow uses `just prod-up` / `just prod-import`.
if ! command -v just >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://just.systems/install.sh | bash -s -- --to /usr/local/bin
fi

echo "▸ Firewall (SSH + HTTP/S)…"
# NB: Docker publishes ports via its own iptables rules that bypass ufw, so the
# real edge filter is the provider firewall (e.g. Hetzner Cloud Firewall). ufw
# here still guards non-Docker ports (SSH) as defence in depth.
ufw allow OpenSSH >/dev/null 2>&1 || ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "▸ Swapfile (2G, if none present)…"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

echo "▸ Unattended security upgrades…"
systemctl enable --now unattended-upgrades || true

cat <<'EOF'

✔ server ready. Next steps:
  1) clone the repo and cd into it
  2) provide config, one of:
       • fresh install:  create .env  (see docker-compose.prod.yml header)
                         mkdir -p uploads && chown -R 65532:65532 uploads
                         just prod-up
       • migrate:        scp the bundle over, then
                         ./scripts/migrate-import.sh genuine-migration-*.tar.gz
  3) point DNS at this server (Cloudflare A record → this IP; proxy on)
EOF
