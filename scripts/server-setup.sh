#!/usr/bin/env bash
# Bootstrap a fresh Ubuntu server to run the genuine.dev Docker Compose stack:
# Docker Engine + compose plugin, a host firewall (22/80/443), a swapfile, and
# unattended security upgrades. Idempotent — safe to re-run. Run as root/sudo.
#
# After this: clone the repo, then either `just prod-deploy` (fresh install) or
# `scripts/migrate-import.sh <bundle>` (moving an existing deployment).
# CI deploys every green commit on master after that (docs/DEPLOY.md).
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
# documented workflow uses `just prod-deploy` / `just prod-import`.
if ! command -v just >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://just.systems/install.sh | bash -s -- --to /usr/local/bin
fi

echo "▸ Non-root deploy user (sudo + docker group, key-only)…"
# Mirrors the hardened old box: a non-root `deploy` user that can run docker and
# sudo without a password, reusing root's authorized key so the same SSH key
# works. Root login is NOT disabled here — do that manually (see the summary)
# only after confirming `ssh deploy@<ip>` works, to avoid locking yourself out.
if ! id deploy >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" deploy
fi
usermod -aG sudo,docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
if [ -f /root/.ssh/authorized_keys ]; then
  install -m 600 -o deploy -g deploy /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
else
  echo "  ⚠ /root/.ssh/authorized_keys not found — add deploy's key before disabling root login"
fi
printf 'deploy ALL=(ALL) NOPASSWD:ALL\n' >/etc/sudoers.d/90-deploy
chmod 440 /etc/sudoers.d/90-deploy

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

✔ server ready. Next steps (run the app as the `deploy` user, not root):
  1) from another terminal, confirm key login works:  ssh deploy@<this-ip>
  2) THEN harden SSH (only after step 1 works, or you can lock yourself out):
       printf 'PermitRootLogin no\nPasswordAuthentication no\n' \
         | sudo tee /etc/ssh/sshd_config.d/99-hardening.conf
       sudo systemctl restart ssh
  3) clone the repo and cd into it
  4) provide config, one of:
       • fresh install:  create .env  (see docker-compose.prod.yml header)
                         mkdir -p uploads && sudo chown -R 65532:65532 uploads
                         just prod-deploy
       • migrate:        scp the bundle over, then
                         just prod-import genuine-migration-*.tar.gz
  5) point DNS at this server (Cloudflare A record → this IP; proxy on)
EOF
