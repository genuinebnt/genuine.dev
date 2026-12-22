# Disaster recovery: rebuild the site on a new VM

One page. Use it when the VM is gone or its disk is unusable. The restore drill (Settings → Backup → Restore
drill, ADR-108) rehearses the first two sources below every month, so this page is what the drill proves.

## What each backup holds

| Source | Where it lives | Restores | Does not hold |
|---|---|---|---|
| Nightly dump (`scripts/backup.sh`) | `~/genuine.dev/backups/*.sql.gz` **on the VM** | everything in Postgres: writing, users, subscribers, comments, analytics, settings | `uploads/` images; the dump is lost with the VM unless you copied `backups/` off the box (ADR-082) |
| GitHub content backup | your private backup repository, `content/` | posts, wiki, TIL, pages, series, topics, glossary, redirects, content settings; every uploaded image too, in `images/`, when **Settings → Backup → Images** is on | users, subscribers, comments, analytics, secrets |
| `uploads/` folder | `~/genuine.dev/uploads/` on the VM | every uploaded image | nothing else |

If the VM is gone and no dump was copied off it, the GitHub backup is what is left: the writing returns (and its
images, with the image copy on), the rest does not. Copy `backups/` and `uploads/` somewhere that is not the VM (a
laptop, object storage) so the first row survives too. The drill fails when a post points at an image missing from `uploads/`.

## Before you start

You need: SSH access to a fresh Ubuntu VM, the repository's deploy key (it is private), DNS for the domain,
and from your password manager the old `.env` values listed under step 3. Never paste them into a chat, a
ticket or a commit.

## 1. New VM

```sh
git clone git@github.com:genuinebnt/genuine.dev.git ~/genuine.dev && cd ~/genuine.dev
sudo scripts/server-setup.sh          # Docker, firewall (22/80/443), swap, unattended upgrades
```

## 2. Point DNS at it

In Cloudflare, change the A record for `blog.<domain>` (proxied) to the new VM's address. Caddy requests the TLS
certificate on first start. Records for `anneal.`, `cv.` and the bare domain live on the same gateway; move them
too when the VM serves them.

## 3. Environment

Create `~/genuine.dev/.env` (mode 600). The names are in `.env.example` and `docs/DEPLOY.md`:

- `DOMAIN`, `SITE_URL`, `POSTGRES_PASSWORD`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (any new values are fine).
- `JWT_SECRET`: use the **old** one if you have it. Sign-in tokens survive, and the tokens sealed in Settings
  (Backup, Publish, Site) stay readable (they are keyed by `SETTINGS_SECRET_KEY`, or by `JWT_SECRET` when that is unset).
  With a new one, you sign in again and paste them again.
- `OPS_TOKEN` (16+ random characters) so the backup scripts can report; optional `SMTP_*`, `MAIL_FROM`, and `COMPOSE_PROFILES=runner` with `RUNNER_TOKEN` and `DOCKER_GID` for runnable code.

## 4. Restore the database (from a dump)

```sh
mkdir -p backups uploads && sudo chown -R 65532:65532 uploads
# copy the dump and your uploads in, then:
docker compose -f docker-compose.prod.yml up -d postgres
gunzip -c backups/<file>.sql.gz | docker compose -f docker-compose.prod.yml exec -T postgres psql -U folio -d folio -v ON_ERROR_STOP=1
just deploy-manual <sha the dump was taken at, or leave blank for master>
```

`deploy-manual` builds the images on the box, applies any newer migrations on start and rolls back on its own if
the new version never becomes healthy. A dump taken before a migration is fine: the backend upgrades it.

## 4b. Restore the writing only (no dump)

Run `just deploy-manual` first for an empty site, sign in, then Settings → Backup: enter the backup repository and
a fine-grained token (Contents: read and write), **Test**, then **Import from backup…** and **Import**. Import only
adds, so running it twice is safe. With the image copy on, the import also brings back every image this server lacks.
With it off, re-upload them; `content/media.json` in the repository lists their names.

## 5. Check it worked

- `https://blog.<domain>/healthz` answers `ok` and the home page loads.
- Sign in; open a post that has an image; open Settings → Backup → **Run a drill now**.
- Re-enable the cron jobs below, then confirm tomorrow's dump appears and Status → Backups shows it.

```sh
0 3 * * *   cd ~/genuine.dev && ./scripts/backup.sh nightly >> backups/backup.log 2>&1 && ./scripts/restore-check.sh >> backups/backup.log 2>&1
*/5 * * * * cd ~/genuine.dev && ./scripts/restore-drill.sh >> backups/backup.log 2>&1
* * * * *   cd ~/genuine.dev && ./scripts/probe.sh >> backups/probe.log 2>&1
```

## How the drill proves this page

Monthly (1st, 04:00 UTC) and on demand, the app restores the latest GitHub content backup into a throwaway
database on the same Postgres server, and the host restores the newest dump into a throwaway container
(`scripts/restore-drill.sh` claims the queued drill). Each checks that the backup loads, no live document older
than the backup is missing, every published document renders, slugs are unique, and every image the posts use is in
`uploads/`, then shows live-against-restored row counts. Nothing live is written. The Status page, the content
health card and Settings → Backup show the verdict: **ok**, **never proven**, **failing**, **stale backup** (a dump
older than two days, or a scheduled content backup older than eight), **overdue** (no pass in 40 days) or
**stalled** (a queued dump drill nobody claimed for two days, so the cron job is missing).
