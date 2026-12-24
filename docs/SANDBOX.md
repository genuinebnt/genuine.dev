# Dev sandbox for cloud and agent sessions

One script, `scripts/sandbox.sh`, turns a fresh Linux container (root, outbound network) into a place where the
backend, the Next dev server, the backend tests and the browser tools all run. Before it, every thread spent its
first minutes installing Postgres and pgvector, finding the wasm target, rebuilding the editor's WASM and rediscovering
the same environment gotchas. Nothing here is used in production; the real stack is `docker-compose.prod.yml`.

## Use it

```bash
scripts/sandbox.sh setup          # once per container: packages, Postgres, databases, toolchain, npm ci, renderer WASM (~1 min)
scripts/sandbox.sh setup --warm   # same, plus compile the backend and every test binary (a few minutes; caches the build)
scripts/sandbox.sh up             # Postgres, API on :3001, Next dev on :3107 (add --prod for build + next start)
scripts/sandbox.sh status
scripts/sandbox.sh down           # stops only the processes `up` started, by pid
eval "$(scripts/sandbox.sh env)"  # the same environment in your own shell (cargo, playwright, parity)
scripts/sandbox.sh token         # owner login token from the running API, for curl/scripts
scripts/sandbox.sh test [args]    # cargo test --workspace --locked against the sandbox Postgres; every test leaves its database behind (about 12 MB), so watch the disk after a few full runs
scripts/sandbox.sh wasm           # rebuild the renderer WASM after touching backend/crates/render*
scripts/sandbox.sh reset-db       # empty dev database (or `reset-db genuine_scratch`); stop the backend first
```

`just sandbox-setup`, `sandbox-up`, `sandbox-down`, `sandbox-status` and `sandbox-test` call the same script; `just`
itself is installed by `setup`. Admin login is `admin` / `admin12345`: the site has one owner and that account can do everything, so it is the dev
superuser. It exists only because `env` sets `ADMIN_PASSWORD` for the sandbox; production gets its passphrase from the host's
`.env` (a release build refuses to start without one) and `.sandbox/` is never deployed. State (pids, logs, uploads) lives in `.sandbox/`,
which git ignores; logs are `.sandbox/backend.log` and `.sandbox/web.log`.

## What `setup` leaves behind

| Piece | Value |
|---|---|
| Postgres | 16 from apt plus `postgresql-16-pgvector`, user `postgres`, password `postgres`, `fsync` off (throwaway) |
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/genuine_dev`, migrated and seeded by the API on boot |
| `SCRATCH_DATABASE_URL` | `.../genuine_scratch`, empty, for trying a migration or a destructive query |
| `TEST_DATABASE_SERVER_URL` | `postgres://postgres:postgres@localhost:5432`; each integration test clones its own database from it |
| Toolchain | `rustup update stable` (the lockfile needs a current rustc) and the `wasm32-unknown-unknown` target |
| Renderer WASM | built with the `wasm` profile to `backend/target/wasm32-unknown-unknown/wasm/genuine_render_wasm.wasm`, `RENDER_WASM_PATH` points at it |
| Frontend | `npm ci` in `frontend/` |
| Browser tools | `CHROMIUM_PATH=/opt/pw-browsers/chromium` and `PARITY_PASSPHRASE` set for `npm run parity` / `review` / `motion` |

Docker is not available in these containers: `genuine-runner --test docker` and anything else that starts containers
only run in CI. The integration tests do not need it because they use the sandbox Postgres.

## Gotchas the script already handles

- **`CARGO_INCREMENTAL=0`** is exported. Incremental artifacts fill the disk allowance quickly; if it fills anyway, delete
  `backend/target/debug/incremental`.
- **Old rustc.** The preinstalled toolchain can be older than the lockfile's `rust-version` (the model crate wanted
  1.97.1 while the image had 1.97.0). `setup` runs `rustup update stable`; if that is impossible, add
  `--ignore-rust-version` to cargo.
- **`localhost`, not `127.0.0.1`.** `SITE_URL`, `NEXT_PUBLIC_SITE_URL`, `API_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` all use
  `localhost`: the API's CORS list and the admin cookie are keyed on `SITE_URL`'s host, so mixing the two breaks login.
- **Uncompressed WASM.** The API serves a `.br` or `.gz` sibling of `RENDER_WASM_PATH` when one exists. The
  backend image writes both; `just render-wasm` and the sandbox's `wasm` delete a stale one, so a rebuild is never hidden.
- **Any renderer change needs a new editor WASM** (`scripts/sandbox.sh wasm`) and a bumped `RENDERER_VERSION` in
  `backend/crates/render/src/html.rs`. To re-render the seed posts in a dev database, delete the
  `site_settings.renderer_version` row and restart the API.
- **`SITE_URL` must match the page origin** (`http://localhost:3107`) or the browser's API calls are blocked by CORS.
- **Next does not proxy `/api`** (only `/uploads` and a few paths). Browser code calls `NEXT_PUBLIC_API_URL`
  (`:3001`) directly; from `page.evaluate` fetch the API on `:3001`, not the page origin.
- **Stop only what you started.** `down` kills by the pid files in `.sandbox/`; never `lsof -ti:3001 | xargs kill`, which
  could hit another thread's server.
- **`frontend/next-env.d.ts`** is rewritten by `next build`; `git checkout frontend/next-env.d.ts` before committing.

## Making new sessions start ready

`setup` is idempotent and takes about a minute, so a session can simply run it. To pay that once instead of in every
thread, put the commands below in the cloud environment's **setup script** (Project settings → Cloud environment → gear
→ Setup script). The script runs as root from the directory that holds the checkouts, and its result is cached:

```bash
if [ -d genuine.dev ]; then (cd genuine.dev && scripts/sandbox.sh setup --warm); fi
```

`--warm` also compiles the backend and test binaries, which is the slow part of a first test run. Whether that
build survives into the cached image depends on the platform keeping `backend/target` (it lives in the checkout); if
it does not, the first `cargo` call in a thread builds it as before and nothing else is lost.
