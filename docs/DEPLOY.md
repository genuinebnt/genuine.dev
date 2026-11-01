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
# 2 GB swap as headroom for memory spikes (images are built in CI, not here)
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

## 8. Start (CI-built images)

The box never builds images. CI builds and tests them for every commit on `master`
(`.github/workflows/ci.yml`, §12) and pushes `ghcr.io/genuinebnt/genuine.dev-{backend,frontend}:<sha>`.
The packages are private, so log in once with a personal access token that has only `read:packages`:

```bash
echo <token> | docker login ghcr.io -u genuinebnt --password-stdin
just prod-deploy            # = deploy/deploy.sh latest
```

`deploy/deploy.sh` is the only deploy path, for CI and by hand. It brings the checkout to the commit, takes a
backup, pulls, and starts the stack with `--wait`. If the Caddyfile changed, it validates it and recreates the
gateway. See §12 for rollback.

> `NEXT_PUBLIC_SITE_URL` is inlined when CI builds the frontend image (`SITE_URL` in
> `ci.yml`). If you change the domain, change it there; the server's `.env` doesn't affect it.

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

Postgres is the **only** source of truth. `scripts/backup.sh [label]` writes
`backups/<timestamp>-<label>.sql.gz` and keeps the newest 14. Every deploy takes one first
(`pre-<sha>`). Schedule a nightly one too, and copy `backups/` off the box: offsite upload
isn't automated yet.

```bash
crontab -e
# nightly at 03:00, from the deploy dir:
0 3 * * * cd /srv/folio && ./scripts/backup.sh nightly >> backups/backup.log 2>&1
```

## 11. Updating

- **Normally nothing to do:** every green commit on `master` deploys itself (§12).
- **By hand:** `just prod-deploy` (master's latest) or `just prod-deploy <sha>` (that commit; also how you
  roll back).
- **Re-seeding a page after changing its seed content**: deploy *first*, then
  `just prod-seed --landing` (home + about). `body_html` is rendered at seed
  time by whichever binary is running, so seeding against an old image bakes in
  the old markup.

## 12. Continuous deployment (GitHub Actions)

One workflow, `.github/workflows/ci.yml`, modelled on anneal's:

| Job | When | What |
|---|---|---|
| `backend` | every push and PR | fmt, clippy `-D warnings`, tests (testcontainers Postgres), `cargo audit` |
| `frontend` | every push and PR | lint, `tsc`, vitest, `next build`, `npm audit --audit-level=high` |
| `images` | push to `master` | builds both images in parallel with the checks, tagged `:<sha>` only |
| `deploy` | push to `master`, after all three | retags `:<sha>` as `:latest`, runs `deploy <sha>` over SSH, smoke-tests `/healthz` and `/` |

A failing commit never becomes `latest` and never reaches the server. Deploys are serialised
(`concurrency: deploy-production`).

**One-time setup:**

1. On your machine, generate a key for CI: `ssh-keygen -t ed25519 -N "" -C folio-ci -f folio-ci`.
2. On the server, append the public key to `~deploy/.ssh/authorized_keys` as a **forced command**, so the
   key can only ever run `deploy <sha>`:
   ```
   command="/srv/folio/deploy/ssh-deploy.sh",restrict ssh-ed25519 AAAA… folio-ci
   ```
   Use the real checkout path. The `deploy` user must be in the `docker` group.
3. In GitHub, create the `production` environment (Settings → Environments), then set the secrets:
   ```bash
   gh secret set DEPLOY_SSH_KEY < folio-ci
   gh secret set DEPLOY_HOST --body 167.233.196.51
   ssh-keyscan -t ed25519 167.233.196.51 | gh secret set DEPLOY_KNOWN_HOSTS
   ```
   Use the origin IP, not the Cloudflare-proxied hostname, which doesn't pass SSH.
   Then delete the local private key.

**Rollback:**
- **Automatic:** if the new containers don't become healthy within 180 s, `deploy.sh` restores the previous
  checkout and images. It only does this when the release added **no** migration: the backend migrates on
  start, and an older binary refuses a database with a migration it doesn't know.
- **When a release did add a migration:** fix forward, or restore the `pre-<sha>` backup from `backups/`
  and then run `just prod-deploy <previous-sha>`.
- **A broken Caddyfile** is caught before anything is replaced: the checkout is restored and the deploy
  fails.

## Notes

- **CORS** is `permissive` on the API, which is fine here because everything is
  same-origin behind Caddy and admin uses bearer tokens (no cookies).
- **`/admin`** is disallowed in `robots.txt`; the API still enforces JWT auth.
- Postgres is **not** exposed to the internet (no published port) — only the compose
  network reaches it.
