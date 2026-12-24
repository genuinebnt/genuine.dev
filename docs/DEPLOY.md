# genuine.dev · production

genuine.dev runs at **https://blog.genuinebasil.dev** on the Hetzner VM (user `deploy`, Ubuntu,
2 vCPU, 4 GB), the same box as anneal. Every push to `master` that passes CI is deployed automatically, the same
way anneal deploys (genuinebnt/anneal, `docs/DEPLOY.md` there).

The server's address is left out of this public repository, so that nobody is handed a way around Cloudflare. It is in the Hetzner console and
in Cloudflare's DNS records; the commands below read it from `$SERVER` (`export SERVER=<address>`).

## How it fits together

```
push to master ──► GitHub Actions (.github/workflows/ci.yml)
                   ├─ backend lint: migration safety, fmt, clippy -D warnings        ┐ side by side
                   ├─ backend tests: one Postgres service, a database cloned per test ┘
                   ├─ frontend checks: lint, tsc, vitest, npm audit                  ┐ side by side
                   ├─ frontend build: next build                                      ┘
                   ├─ cargo audit (only when a Cargo.lock changed, and weekly)
                   ├─ images (in parallel with the checks)
                   │    ├─ build + push ghcr.io/genuinebnt/genuine.dev-backend:<sha>
                   │    └─ build + push ghcr.io/genuinebnt/genuine.dev-frontend:<sha>
                   └─ deploy (master only, after all of them)
                        ├─ ssh deploy@VM "deploy <sha>"  ─► deploy/ssh-deploy.sh ─► deploy/deploy.sh
                        ├─ smoke test https://blog.genuinebasil.dev/healthz and /
                        └─ retag :<sha> as :latest (unless the server skipped an older commit)

VM (checkout at ~/genuine.dev, compose project "genuinedev", docker-compose.prod.yml)
  caddy      the shared gateway for *.genuinebasil.dev (gateway/Caddyfile); ports 80/443, behind Cloudflare
     │         blog.{$DOMAIN} → backend:3001 (/api, /uploads, feeds, /healthz), frontend:3000 (everything else)
     │         anneal.{$DOMAIN} → anneal-app:8787 over the external `edge` network
     │         /_next/static from kept_build_files; caddy:3001 → backend for the page server's own requests
     │         {$DOMAIN}, cv.{$DOMAIN} → static pages from the sibling ~/landing checkout
  backend    Rust API, distroless; applies migrations on start; uploads in ./uploads
  frontend   Next.js (NEXT_PUBLIC_SITE_URL is baked in by CI)
  postgres   pgvector/pgvector:pg17, volume pgdata
```

- **Order:** deploy jobs run one at a time in the order their checks finish, which is not always commit order. A
  commit older than the running release is skipped ("deploy: superseded" in the job log), so it can't replace a
  newer one. Only CI's key is held to this: on the VM, `just prod-deploy <sha>`, `just deploy-manual <sha>` and
  `just rollback` still go back. The script's tests: `python3 -m unittest discover -s deploy -p 'test_*.py'`.
- **Images** of a CI deploy are built in CI, not on the VM (a release build competes with the other sites for
  memory; a deploy from the server itself does build there, see Deploying without CI).
  cargo-chef and the GitHub Actions cache keep a code-only rebuild fast. A failing commit is never tagged
  `latest` and never reaches the server.
- **The deploy key** in the `DEPLOY_SSH_KEY` secret is a dedicated key, not anyone's personal one. On the VM,
  `~/.ssh/authorized_keys` pins it to `command="/home/deploy/genuine.dev/deploy/ssh-deploy.sh",restrict`, so all
  it can do is deploy a commit. `DEPLOY_KNOWN_HOSTS` pins the VM's host keys; `DEPLOY_HOST` is its address.
  anneal has its own key pinned to its own script; the two never share one.
- **Registry access:** the deploy job pipes its short-lived `GITHUB_TOKEN` to `deploy.sh`, which logs in to
  ghcr.io, pulls, and logs out. Nothing long-lived for the registry is stored on the VM.
- **The checkout:** `deploy.sh` runs `git fetch origin master` on the VM, and this repository is private, so the
  checkout's remote must fetch without a prompt (a read-only GitHub deploy key on the VM, for example).
- **Secrets on the VM** live in `~/genuine.dev/.env` (mode 600, git-ignored): `DOMAIN`, `SITE_URL`,
  `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, optional `SMTP_*`/`MAIL_FROM` (blank
  means emails are logged; see `ops/MAIL.md`). GitHub tokens are not set here: you paste them in Settings.
  `FOLIO_TAG` is set by `deploy.sh`, not in `.env`.
- **The gateway** fronts every site on the box, so `deploy.sh` validates a changed `gateway/Caddyfile` before anything is
  replaced, and the running Caddy then reads it (`caddy reload`) without closing a connection. Its container is replaced only
  when its own settings in the compose file change, which cuts every site off for about a second.
- **Disk hygiene:** before it pulls, `deploy.sh` trims Docker's build cache (every site's) to the newest 4 GB (`BUILD_CACHE_KEEP`)
  and removes dangling layers and every genuine.dev image except the running release and the one `rollback` starts. At the end it
  logs how full the disk is and what uses it (lines with `deploy: disk:`; sizes only, the log is public). It never touches a volume,
  a backup or an upload.
  Container logs use Docker's `local` driver (5 × 10 MB, compressed). `ops/` has the weekly prune timer.

## What a reader notices

Nothing, in the order `deploy.sh` replaces things (ADR 2026-12-24-deploys-without-a-gap):

1. The gateway reads its new Caddyfile.
2. The runner is replaced. A Run pressed in that second fails.
3. The API is replaced, one at a time because runs, schedules and mail belong to a single process. The gateway holds requests that
   cannot connect for up to 15 seconds, so they take a second or two longer. A migration that takes longer than that is noticed.
4. The new page server starts beside the old one, makes the home page once, and only then is the old one stopped. Both run for a few
   seconds and need their memory together; the log says how much was free. If the new one never shows the page, the old one stays.

A page that was open before the deploy finds its scripts in the `kept_build_files` volume, where every version leaves its own for a week.
The Caddy version is pinned: files packed ahead must be sent with their length, which older versions leave out.

### When the site cannot answer

The gateway then gives `gateway/unavailable.html` with a 503 (ADR 2026-12-24-site-closed-by-the-gateway). Settings → Site notice →
Maintenance gives the same page on purpose, with your words and a time to open again. Closed or not, you see the site while signed in, and
the check at the end of a deploy gets through by its `X-Deploy-Check` header.

| What is down | What a reader gets |
|---|---|
| The page server, the API or both, or the site is closed | The page, in the theme that is on |
| The whole server | A returning reader: the article they saved, or the page kept in their browser. A new one: Cloudflare's own page |

If the API is stopped while the site is closed, it stays closed until the API runs again, past its time too.

To look at the page: `/unavailable`, or with a theme `/unavailable?festival=halloween`.

To try a change to any of this, start Docker, build stand-in images with two commits' tags, and run `FOLIO_SKIP_PULL=1 deploy/deploy.sh <sha>`
in a clone with a loop of requests beside it.

## Runnable code (optional)

Code blocks fenced ` ```python run="true" ` get a Run button that executes the published code in a throwaway
Docker container (Rust, Python, JavaScript, Go, shell). The design and threat model are ADR-080
(`docs/ARCHITECTURE.md`). It is off until the owner opts in on the VM, once:

1. Add to `~/genuine.dev/.env`: `COMPOSE_PROFILES=runner` and `RUNNER_TOKEN=$(openssl rand -hex 32)`.
2. Deploy (push to master, or run `deploy.sh latest`). It starts the `runner` service and pulls the five sandbox
   images (about 1.5 GB) in the background; until an image lands, that language answers "still being prepared".
3. Optional, once (**not yet installed on the production VM**; it needs sudo and the owner's go-ahead): keep the sandbox
   images fresh between deploys with the nightly timer. Every deploy already re-pulls the sandbox images, so the Rust
   nightly toolchain updates at least as often as you deploy; the timer makes it daily regardless,
   `sudo install -m644 ops/sandbox-images.service ops/sandbox-images.timer /etc/systemd/system/` then
   `sudo systemctl daemon-reload && sudo systemctl enable --now sandbox-images.timer` (edit `WorkingDirectory` in the
   service if the repo is not at `/home/deploy/genuine.dev`). The runner has no internet, so the host pulls.
4. Mark a block runnable in the editor (Block tab → "Runnable"), publish, and press Run.

**Status: enabled on the production VM since 2026-11-02** (`COMPOSE_PROFILES=runner`, `RUNNER_TOKEN` and `DOCKER_GID`
are in the VM's `.env`; the five sandbox images are pulled). To check without VM access: `POST /api/run` on the site
answers 404 for an unknown page (503 "Running code isn't set up" means it is off), and a published page with a
` ```python run="true" ` block shows a working Run button.

**Working on it without VM access.** Nothing about the feature needs the VM. Locally: Docker running, then
`RUNNER_TOKEN=<16+ characters> cargo run -p genuine-runner` (it listens on `RUNNER_BIND_ADDR`) and start the backend
with `RUNNER_URL=http://127.0.0.1:3002` and the same `RUNNER_TOKEN`. The real-container guarantees are tested with
`cargo test -p genuine-runner --test docker -- --ignored --test-threads=1`. Only deploying and the VM's `.env` need
SSH; an agent without it should push to `master` and leave the deploy to whoever has access (CI, or
`just deploy-manual` on the VM).

To turn it off, remove `COMPOSE_PROFILES=runner` and redeploy; the Run button then answers that running code is
not set up. Sandbox images are pinned by tag in `backend/crates/runner/src/language.rs`, except Rust, which follows the official
`rustlang/rust:nightly-slim` (so nightly features work) and relies on the nightly timer below to stay current. Pin one by digest with
`RUNNER_IMAGE_PYTHON=python@sha256:…` (also `_RUST`, `_JAVASCRIPT`, `_GO`, `_SHELL`) in `.env`. The assistant's `code.rust_check` also runs clippy, rustfmt and Miri, from the site's own `genuine.dev-rust-tools` image (`backend/Dockerfile.rust-tools`, pinned to one nightly): CI pushes it once per date and `deploy.sh` pulls it. `RUNNER_IMAGE_RUST_TOOLS` points at another one; until it is there the check answers "not in this site's image". Sandboxes run
outside the compose memory limits: at most `RUNNER_MAX_CONCURRENT` (default 2) at once, each capped at 128–512 MB,
so budget about 1 GB of headroom on the VM. Only the small `docker-proxy` service mounts the Docker socket; it passes
the runner container and image-inspect calls only. `RUNNER_DAILY_RUNS` (default 500) caps runs per UTC day site-wide and
the API allows each reader 10 runs a minute and 100 a day.

## Public pages near the readers (optional)

Cloudflare can keep the public pages and drop them when something is published: two lines in `.env` and one rule, see
[EDGE-COPIES.md](EDGE-COPIES.md#switching-it-on).

## Keeping data safe

Postgres is the only source of truth for the site's content and subscribers. Three guards protect it:

1. **CI** (`scripts/check-migrations.py`, the "Migration safety" step) fails a push that edits, renames or
   deletes an applied migration (sqlx would refuse to start), and a *new* migration that can destroy stored data
   (DROP TABLE or COLUMN, TRUNCATE, DELETE FROM, ALTER COLUMN TYPE, an UPDATE with no WHERE) unless it carries a
   `-- allow-data-loss: <why>` comment. Annotated ones show as a warning on the run, so an intended loss is
   visible before it ships.
2. **Every deploy backs up first:** `deploy.sh` starts Postgres alone and runs `scripts/backup.sh pre-<sha>`
   before the new backend (and its migrations) starts.
3. **Rollback is automatic only when it is safe:** if the new containers aren't healthy within 180 s and the
   release added no migration, `deploy.sh` restores the previous checkout and images. With a new migration it
   stops and leaves it to a person (an older binary refuses a database with a migration it doesn't know).

Migrations that destroy data and are already on master, written before the CI guard existed (prod hasn't run
them yet if it stops at 0015):

| Migration | What it removes |
|---|---|
| `0016_embeddings_join_documents` | `document_embeddings.document`, a duplicate copy of each document |
| `0017_search` | `documents.search_tsv`, the old search column it replaces |
| `0020_newsletter_lifecycle` | unsubscribed subscribers (ADR-046) |

**Backups:** `scripts/backup.sh [label]` writes `backups/<timestamp>-<label>.sql.gz`, keeps the newest 14 nightly dumps
plus the newest 8 Sunday ones, and reports the outcome to the app. Set `OPS_TOKEN` (16+ random characters) in the
host `.env` so the report is accepted; without it the scripts still work and just do not report. `SITE_URL` is already there.
`scripts/restore-check.sh` (or `just backup-check`) restores the newest dump into a throwaway database and records
pass or fail; a failure, a failed dump or an unusually slow dump raises a notification, and Settings → Profile and SEO shows
the latest state. Offsite upload is not automated yet (ADR-082); copy `backups/` off the box for real safety.

```sh
0 3 * * * cd ~/genuine.dev && ./scripts/backup.sh nightly >> backups/backup.log 2>&1 && ./scripts/restore-check.sh >> backups/backup.log 2>&1
```

**Uptime probe and deploy history:** `scripts/probe.sh` checks the home page and `/healthz` from the box and posts the result
to `/api/ops/probes`; a check it cannot deliver waits in `backups/probe-queue.jsonl` and goes out with the next one, so an outage
the API could not hear about is still recorded afterwards. Two failed checks in a row open an incident and a notification; the
next success closes it. `deploy/deploy.sh` posts each deploy's outcome to `/api/ops/deploys`. Both feed the public `/status` page and
need the same `OPS_TOKEN`.

```sh
* * * * * cd ~/genuine.dev && ./scripts/probe.sh >> backups/probe.log 2>&1
```

**Restore drill** (ADR-108): the app restores the newest GitHub content backup into a throwaway database, and the
newest dump is restored on the host, on the 1st of each month and whenever Settings → Backup → "Run a drill now" is
pressed. The host half needs one more cron line, which claims the drill the app queued and runs
`scripts/restore-check.sh --drill <id>`; without it the dump drill shows as "queued" and the verdict turns to
"stalled" after two days.

```sh
*/5 * * * * cd ~/genuine.dev && ./scripts/restore-drill.sh >> backups/backup.log 2>&1
```

`docs/DISASTER-RECOVERY.md` is the full rebuild-on-a-new-VM runbook; the drill proves its first steps. A drill on
a truly clean machine is still worth doing once a year. Drill done: _not yet_.

To restore one (stop the backend first so it doesn't write meanwhile):

```sh
docker compose -f docker-compose.prod.yml stop backend frontend
gunzip -c backups/<file>.sql.gz | docker compose -f docker-compose.prod.yml exec -T postgres psql -U folio -d folio
just prod-deploy <the sha that matches the dump>
```

## Everyday operations (on the VM, in `~/genuine.dev`)

```sh
docker compose -f docker-compose.prod.yml ps               # status
just prod-logs backend                                     # logs (or no argument for every service)
just prod-deploy                                           # redeploy master's latest images (= deploy/deploy.sh latest)
just prod-deploy <sha>                                     # roll back or forward to a specific commit's images
just prod-seed --landing                                   # re-seed the home page after a deploy that changed it
```

The backend adds any missing demo seed content on every start (ADR-065): it never overwrites an existing page and
never re-creates one you deleted, so nothing needs running after a deploy. `just prod-seed --refresh` is the only
seed command that overwrites, and it overwrites every seed page with the shipped text.
It also adds the demo activity the boards show (analytics, notifications, a draft and a scheduled post, comments,
likes and the rest) once per block (ADR-067); demo rows carry `is_demo`.

By hand, the pull needs `docker login ghcr.io` once (a token with only `read:packages`), because the packages
are private. CI passes its own token instead.

## Deploying without CI

When GitHub Actions can't run (billing, an outage) the VM can build and ship master itself. On the VM, in
`~/genuine.dev`, as the deploy user:

```sh
just deploy-manual            # fetch origin/master, build the images here, back up, deploy, smoke test
just deploy-manual <sha>      # the same for one commit
just rollback          # back to the previous release's images, still on the box
```

Without `just`: `deploy/deploy-manual.sh`, `deploy/deploy-manual.sh <sha>`, `deploy/deploy-manual.sh rollback`.

Before building it runs `scripts/check-migrations.py` against the running release and stops if a migration could lose
data, the check CI does otherwise. The Rust builds use one core so the other sites on the box keep one; put
`DEPLOY_BUILD_JOBS=2` in `.env` to build faster at their expense.

It builds the backend and frontend images (and the runner when `COMPOSE_PROFILES` in `.env` includes `runner`) with the
Dockerfiles and tags CI uses, then runs `deploy/deploy.sh` with `FOLIO_SKIP_PULL=1`, so the registry is not involved.
That script takes the pre-deploy backup, starts the stack (the backend applies migrations), and rolls back itself if
the backend never becomes healthy. The smoke test then fetches `/healthz`, `/` and the first post from `SITE_URL`.
Nothing from `.env` is printed. The first build takes long (see below); later ones reuse Docker's layer cache. `deploy.sh` trims
that cache to the newest 4 GB (`BUILD_CACHE_KEEP=6GB deploy/deploy-manual.sh` changes it), because each build adds about
10 GB and two deploys filled the 38 GB disk. The
release a deploy replaces is kept, which is what `rollback` starts. As with CI, a rollback across a release that
added a migration needs the backup instead (see "Keeping data safe").

### Memory for a build

Compiling the app needs about 3.8 GB at its peak, and turning the optimiser down does not change that much (measured
2026-12-22; a cold build on one core took 38 minutes). `deploy-manual.sh` will not start with less than 5 GB of memory
and swap free. On a 4 GB server add swap once, after checking that `df -h /` shows at least 15 GB free:

```sh
sudo fallocate -l 4G /swapfile-build && sudo chmod 600 /swapfile-build && sudo mkswap /swapfile-build
sudo swapon /swapfile-build && echo '/swapfile-build none swap sw 0 0' | sudo tee -a /etc/fstab
```

A build that swaps is slow and the other sites on the box slow down while it runs. A server with 8 GB avoids both.

## Deploy from the admin UI

Settings → Deploy has two routes. The first needs no login to the server.

### Through GitHub (no server login)

1. On GitHub, create a fine-grained token (the link in Settings → Deploy fills in the name and permission): repository
   access **only** `genuinebnt/genuine.dev`, permission **Actions: read and write**.
2. Paste it into Settings → Deploy → GitHub access and press Save. It is sealed with the server's key
   (`SETTINGS_SECRET_KEY`, else `JWT_SECRET`) and never sent back to the browser or copied into the content backup.
3. Press **Deploy latest** and enter your passphrase. GitHub runs CI on master and its deploy job ships it.

It only ships the latest master, shows no log here (use "Watch runs on GitHub") and cannot roll back. It needs
Actions to be working and the deploy secrets below. The token can start, cancel and re-run workflows but cannot change
code; remove it in the same panel.

### Through the server agent (log and roll back)

The panel then also shows the commits on master that are not live, and has **Roll back** with a live log and the last
10 deploys. It works when GitHub Actions is unavailable (billing, an outage), because the VM ships master itself.

How it is built (ADR-106): a small **deploy agent** (`deploy/agent/deploy_agent.py`, Python 3 standard library only)
runs on the VM as the deploy user under systemd and runs `deploy/deploy-manual.sh` (build here, back up, deploy, smoke
test, roll back on failure). The API container talks to it over a unix socket and has **no Docker access**. The agent
answers one deploy at a time, only deploys commits that are on `origin/master` of this checkout, and keeps each
deploy's log and result on disk, so the log survives the API restarting during a deploy.

Every start, by either route, needs your passphrase again, is limited to 6 per hour, and appears in Settings → Security
→ Audit log (`POST /admin/deploys/<latest|sha|rollback>`). The admin API authenticates with a bearer token, not a cookie,
so there is no cross-site request to forge. The agent's token is never written to the log.

**Deploy new commits automatically** (a switch in the panel, off by default): the agent checks `origin/master` every
minute and deploys what is new, without tests. A commit that failed is not retried, and rolling back turns the switch
off. Turn it on only when GitHub Actions no longer deploys, or both will deploy the same commit at once.

### Reading a private repository

The agent fetches with the deploy user's SSH key. `scripts/install-deploy-agent.sh` says whether that key answers. If
it does not, on the VM as the deploy user: `ssh-keygen -t ed25519 -f ~/.ssh/genuine-dev-read`, add the `.pub` file
under the repository's Settings → Deploy keys (read-only), add `Host github.com` with that `IdentityFile` to
`~/.ssh/config`, and run `git remote set-url origin git@github.com:genuinebnt/genuine.dev.git`.

### One-time setup on the VM

SSH into the VM and run one of these. As the deploy user, if it has passwordless sudo:

```sh
cd ~/genuine.dev && git pull --ff-only origin master && scripts/install-deploy-agent.sh
```

If the box is key-only and the deploy user has no sudo password (sudo asks for one), log in as root instead:

```sh
cd /home/deploy/genuine.dev && runuser -u deploy -- git pull --ff-only origin master && scripts/install-deploy-agent.sh
```

The script works out which user owns the checkout and runs the agent, git and docker as that user either way.

`scripts/install-deploy-agent.sh` checks the prerequisites (Python 3.8+, git, docker, sudo), creates the agent's token
once and puts it in `/etc/genuine-deploy-agent.env` (root, mode 600) and in `.env`, installs and starts the systemd
unit fitted to this checkout and user, checks the socket answers, and restarts the API on the image it is already
running so it gets the token and the socket. Nothing is built. Then open Settings → Deploy: the pill says "agent ready".

It is safe to run again (it keeps the token, restarts the service, and leaves the API alone when it already has the
token). Run it again after changing `ops/deploy-agent.service`. If the agent stops answering:
`sudo systemctl status genuine-deploy-agent` and `sudo journalctl -u genuine-deploy-agent -n 50`.
After a change under `deploy/agent/`, run `sudo systemctl restart genuine-deploy-agent` when no deploy is running (a
restart does not kill a deploy in flight).

If the panel says the agent is not answering: `sudo systemctl status genuine-deploy-agent` and
`journalctl -u genuine-deploy-agent`. `just deploy-manual` always works without it.

Tests: `python3 -m unittest discover deploy/agent` (agent protocol) and `cargo test deploy` (API and client).

## Forgot the passphrase

There is one account, and sign-in asks only for the passphrase. `ADMIN_PASSWORD` in `.env` only seeds that account
the first time the backend starts on an empty database, so editing it later changes nothing. To set a new
passphrase, run this on the VM, in `~/genuine.dev`:

```sh
just prod-reset-password        # or: deploy/reset-password.sh
```

It asks for the new passphrase twice without echoing it (at least 8 characters) and pipes it to the backend
container's `reset-password` binary over stdin, so it never appears in a command line, an environment variable or a
log. Sign in with the new one straight away; no restart is needed.

Sessions that are already signed in stay valid until their token expires. To end them now, change `JWT_SECRET`
in `.env` and run `just prod-deploy`.

## One-time setup: continuous deployment (owner only)

**Done on 2026-11-02** for the current VM; keep this as the record and for a replaced VM. Run it on your own
machine, where you can SSH to the VM and are logged in to `gh`. Until it is done, the deploy job fails at once.

A run that *started* before the secrets existed keeps empty values, and re-running a superseded run is cancelled
by the next commit's run. If the deploy step shows `SSH_KEY:` empty, the next push to `master` deploys.

1. A dedicated key for CI, and its forced command on the VM:

   ```sh
   ssh-keygen -t ed25519 -N "" -C genuine-dev-ci -f genuine-dev-ci
   printf 'command="/home/deploy/genuine.dev/deploy/ssh-deploy.sh",restrict %s\n' "$(cat genuine-dev-ci.pub)" |
     ssh deploy@$SERVER 'cat >> ~/.ssh/authorized_keys'
   ```

2. The three secrets (the address is the origin IP: Cloudflare doesn't pass SSH):

   ```sh
   gh secret set DEPLOY_SSH_KEY -R genuinebnt/genuine.dev < genuine-dev-ci
   gh secret set DEPLOY_HOST -R genuinebnt/genuine.dev --body $SERVER
   ssh-keyscan -t ed25519,ecdsa,rsa $SERVER | gh secret set DEPLOY_KNOWN_HOSTS -R genuinebnt/genuine.dev
   rm genuine-dev-ci genuine-dev-ci.pub
   ```

   The `production` environment is created by the first deploy run; nothing to make by hand.

3. Check the VM side once:

   ```sh
   ssh deploy@$SERVER 'cd ~/genuine.dev && git fetch -q origin master && echo fetch ok && groups | grep -qw docker && echo docker ok'
   ```

   Both lines must print. If the fetch prompts or fails, give the checkout a read-only deploy key
   (`ssh-keygen -t ed25519 -f ~/.ssh/genuine-dev-read` on the VM, add the `.pub` under the repository's
   Settings → Deploy keys, and point `origin` at `git@github.com:genuinebnt/genuine.dev.git`).

4. Re-run the latest master run (Actions → CI → Re-run all jobs) or push to master. The first run with the new
   `deploy.sh` can't roll back automatically (the old containers carry no revision label), so watch it.

## Fresh box (if the VM is ever replaced)

`scripts/server-setup.sh` (as root) installs Docker, `just`, a firewall, swap, unattended upgrades and the
`deploy` user. Then, as `deploy`: clone into `~/genuine.dev`, create `.env` (above), run
`mkdir -p uploads && sudo chown -R 65532:65532 uploads` (the backend is distroless uid 65532), create the shared
network with `docker network create edge`, clone `genuinebnt/landing` next to it for the static pages, and run
`just prod-deploy`. To move an existing deployment instead, see README "Migrating to a new server"
(`just prod-export` / `just prod-import`). Then repeat the one-time setup above with the new IP, and point the
Cloudflare A records at it. `NEXT_PUBLIC_SITE_URL` is baked in by CI (`SITE_URL` in `ci.yml`); change it there if
the domain changes.

## Notes

- **CORS** is `permissive` on the API, which is fine here because everything is same-origin behind Caddy and
  admin uses bearer tokens (no cookies).
- **`/admin`** is disallowed in `robots.txt`; the API still enforces JWT auth.
- Postgres is **not** exposed to the internet (no published port); only the compose network reaches it.
