# Go-live runbook — single VPS (Hetzner)

Deploys the whole stack — Next.js frontend, Rust API, Postgres, and Caddy (auto-TLS) —
to **one small VPS** via `docker-compose.prod.yml`. Target box: **Hetzner CX22**
(2 vCPU / 4 GB, ~€4.5/mo). DigitalOcean/Linode droplets work identically.

Expected memory footprint (mem_limits in the compose file):
Postgres ≤512 MB · frontend ≤512 MB · backend ≤256 MB · Caddy ≤64 MB — comfortable on 4 GB.

Written to be run by hand, step by step, with each smoke-test/checkpoint verified
before moving on — not a script to fire and walk away from.

---

## 1. Register a domain

Skip if you already own one. Cloudflare Registrar or Porkbun are both cheap with a
clean DNS UI; Namecheap works fine too. Nothing else to configure here yet — the A/AAAA
records get added in step 3, once the box has an IP to point at.

## 2. Provision the box

- Create a Hetzner CX22 with **Ubuntu 24.04**. Add your SSH key at creation time.
- Note the box's public IPv4 (and IPv6, if assigned).

## 3. Point DNS at the box

In your registrar/DNS provider: add an **A record** (`@` → the box's IPv4, and `www`
if wanted) and an **AAAA** → IPv6 if you have one. Caddy provisions TLS automatically
once DNS resolves — confirm with `dig <domain>` before moving on; the build in step 8
will otherwise succeed but Caddy will sit retrying the cert issuance.

## 4. Harden + install Docker (as root, first login)

```bash
apt update && apt upgrade -y
adduser deploy && usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy   # copy your key
# Firewall: SSH + HTTP + HTTPS only
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
# Docker
curl -fsSL https://get.docker.com | sh
usermod -aG docker deploy
# Rust builds with LTO can exceed RAM — add 2 GB swap so `compose build` never OOMs
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

Re-login as `deploy` for the rest.

## 5. Get the deploy files

```bash
sudo mkdir -p /srv/folio && sudo chown deploy:deploy /srv/folio
cd /srv/folio
git clone <your-repo-url> .            # or scp just the repo
```

## 6. Configure `.env` (next to `docker-compose.prod.yml`)

```bash
cat > .env <<'EOF'
DOMAIN=genuine.dev
SITE_URL=https://genuine.dev
POSTGRES_PASSWORD=<openssl rand -base64 24>
JWT_SECRET=<openssl rand -base64 48>
ADMIN_USERNAME=admin
ADMIN_PASSWORD=<a strong password>
# Newsletter (optional — leave blank to just log emails):
SMTP_HOST=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
MAIL_FROM=genuine.dev <hello@genuine.dev>
EOF
chmod 600 .env
```

Generate secrets with `openssl rand -base64 48`. **Never** ship the dev `admin/admin`.

Leaving `SMTP_*` blank is a legitimate launch choice, not a placeholder to feel bad
about — subscribe/confirm/unsubscribe all still work, `LogMailer` just logs the email
instead of sending it. Add a real provider (Resend/SES/Postmark/etc.) later; it's an
env-var change + restart, no code change, no migration.

## 7. Prepare the uploads directory

The backend runs as distroless **nonroot (uid 65532)** and bind-mounts `./uploads`,
so uploaded images survive redeploys. Give the host dir to that uid:

```bash
mkdir -p uploads && sudo chown -R 65532:65532 uploads
```

## 8. Build + start

**Option A — build on the box** (simplest; the 2 GB swap from step 4 covers the Rust LTO build):

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

**Option B — pull prebuilt images from GHCR** (keeps the box light; recommended once CI runs).
The `.github/workflows/deploy.yml` action pushes `ghcr.io/<owner>/<repo>-{backend,frontend}`
on every push to `master`. Make those packages public (or `docker login ghcr.io`), then:

```bash
# in .env, point at your images:
#   BACKEND_IMAGE=ghcr.io/<owner>/<repo>-backend:latest
#   FRONTEND_IMAGE=ghcr.io/<owner>/<repo>-frontend:latest
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

> If you change the domain, rebuild the **frontend** — `NEXT_PUBLIC_SITE_URL` is
> inlined at build time (it comes from `SITE_URL` via the compose build arg).

## 9. Smoke test

```bash
curl -fsS https://<domain>/healthz            # backend up
curl -fsS https://<domain>/ | head            # frontend served over TLS
curl -fsS https://<domain>/robots.txt
```

Then in a browser: load the site, open `/admin/login` (your `ADMIN_PASSWORD`),
**publish a post**, **upload an image** in the editor and confirm it renders at
`/uploads/...` (redeploy and confirm it's still there → volume works), post a comment
(spam the form to see the 429 rate-limit), and, if SMTP is set, subscribe and confirm
the email arrives.

## 10. Backups (do this before writing real posts)

Postgres is the **only** source of truth. Schedule the included script and add an
offsite copy (edit the TODO in `scripts/backup.sh` — Backblaze B2 / Hetzner Storage Box):

```bash
crontab -e
# nightly at 03:00, from the deploy dir:
0 3 * * * cd /srv/folio && ./scripts/backup.sh >> backup.log 2>&1
```

## 11. Updating

- **Building on the box** (the default — `BACKEND_IMAGE`/`FRONTEND_IMAGE` unset,
  so compose uses the `genuine-dev-*:local` fallbacks): `just prod-up`
- **Running CI-built images** (`BACKEND_IMAGE`/`FRONTEND_IMAGE` set to registry
  paths in `.env`): `just prod-deploy`. On a box without those set, `pull` fails
  with *"repository does not exist"* — there is no registry image to pull, so
  use `prod-up`.
- **Re-seeding a page after changing its seed content**: deploy *first*, then
  `just prod-seed --landing` (home + about) — `body_html` is rendered at seed
  time by whichever binary is running, so seeding against an old image bakes in
  the old markup.
- Or uncomment the `deploy:` job in `.github/workflows/deploy.yml` and set the
  `VPS_HOST` / `VPS_USER` / `VPS_SSH_KEY` repo secrets for push-to-deploy.

## Notes

- **CORS** is `permissive` on the API, which is fine here because everything is
  same-origin behind Caddy and admin uses bearer tokens (no cookies).
- **`/admin`** is disallowed in `robots.txt`; the API still enforces JWT auth.
- Postgres is **not** exposed to the internet (no published port) — only the compose
  network reaches it.
