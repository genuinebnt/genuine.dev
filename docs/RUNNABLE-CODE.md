# Runnable code blocks

Readers press **▶ Run** on a code block and see the program's output below it (the `Extras` board's
"Runnable code"). Decision record: ADR-080 in [ARCHITECTURE.md](ARCHITECTURE.md). Setup on the server:
[DEPLOY.md](DEPLOY.md#runnable-code-optional).

## How it works

```
browser ──POST /api/run {slug, block}──▶ API ──POST /run (bearer token)──▶ runner ──docker run──▶ sandbox container
        ◀────────── NDJSON stream, relayed line by line ──────────────────────◀───────── stdout / stderr ──────┘
```

- **Authoring.** A fence marked `run="true"` (editor: Block tab → "Readers can run it", or the `run` switch in the
  block header) is runnable. Languages: Rust (on the **nightly** toolchain, so `#![feature(...)]` works), Python, JavaScript, Go, shell (`rs`, `py`, `js`, `golang`, `sh`, `bash`
  and the like are accepted). The renderer draws the button, numbering runnable blocks in document order.
- **What runs.** The client sends only `{slug, block}`. The API looks up the page's *published* Markdown and takes the
  source of that block (`render::runnable_sources`). Nothing a reader types is ever executed, so the sandbox
  cannot be used for code the author did not publish. (The board also says readers can edit and re-run; that is
  deliberately not built, see "Not built".)
- **The runner** (`backend/crates/runner`, its own image and compose service) is the only component with the Docker
  socket. It has one endpoint, guarded by a shared secret, and starts a container per request with a fixed argument
  list (`sandbox.rs`). The source goes in on stdin and is written to the container's tmpfs, so it never appears in a
  command line.
- **Streaming.** The runner emits one JSON object per line (`stdout`, `stderr`, `finished` or `failed`). The API
  relays the bytes untouched; Caddy flushes them (`flush_interval -1` on `/api/run`). Closing the page or pressing
  **■ Stop** drops the connection, and the runner kills the container.

A demo the assistant proposes is run here before it is offered (`POST /api/admin/code/proposal`, admin only): it must
state its output or assert something, and pass twice (ADR 2026-12-22-proposals-are-checked-before-they-are-offered).

The assistant can also run what a draft already holds and try a corrected version (`code.list_blocks`, `code.run_block`,
`POST /api/admin/code/run`; ADR 2026-12-22-assistant-runs-the-code-it-fixes). A request's `task` may be `test`, which runs the
tests in the code: `rustc --test`, `python3 -m unittest`, `node --test`. Shell and Go have no such mode.

## Code projects (a whole project as one runnable unit)

A `:::codebase` block with exactly one `run="true"` fence is **one runnable unit**: it counts once among the page's
runnable blocks (its entry fence takes the project's place in the numbering) and its header carries the Run button
(`data-run`, `.cp-run`). More than one entry, or none, means view only. The client still sends only `{slug, block}`.

- **What runs.** `render::runnable_sources` yields `RunnableSource::Block` or `RunnableSource::Project`; the API turns a
  project into a runner `Project { entry, files }` from the published Markdown, never from anything a reader typed.
- **Payload.** The runner receives the files as one ustar archive on stdin (`runner::project`, `to_tar`), and the in-container
  script is `mkdir /tmp/p && tar -x -f - -C /tmp/p && cd /tmp/p && <command for the entry>`. No file content or name reaches
  a command line. Python, Node and shell run the entry with the tree as the working directory; Rust runs
  `rustc --edition 2024 ./entry` (so `mod x;` finds its sibling files); Go uses `go run ./dir` when a `go.mod` is in the
  project, else `go run ./entry`. Std only: `Cargo.toml` is displayed, never read.
- **Validation (`Project::problem`, checked by the API and again by the runner).** 1 to 24 files, 64 KB in all, paths
  of `[A-Za-z0-9._/-]` with no `..`, no empty segment, no duplicate, no file used as a folder, the entry among the files.
- **Same sandbox.** The container flags, limits and threat model below are unchanged: the archive is extracted inside the
  read-only-root container onto its tmpfs, as the unprivileged user, with no network. A path that tried to escape the
  extraction directory is refused before any container starts.
- **Editor.** The block header and the Block tab have a "Readers can run it" switch. On sets the entry to the open file (or
  the first file the sandbox can run); off clears it. It is disabled with a reason when the project has no Rust, Python,
  JavaScript, Go or Shell file (`lib/codeProject/runnable.ts`, mirroring `Language::from_fence_token`).

## Threat model

Assume a hostile reader with unlimited requests, who can make the published code do anything it can express
(the author is trusted; a block can still be hostile code the owner pasted from elsewhere).

| Threat | Control |
|---|---|
| Escape from the container to the host | Default Docker seccomp profile (never `unconfined`), `--cap-drop ALL`, `no-new-privileges`, non-root user `65534`, read-only root, no `--privileged`, no host mounts, no `--pid`/`--net host`, `--ipc none`. Kernel and runtime are patched with the host. |
| Reaching the internet, the host or other services | `--network none`: the container has no interface but loopback. |
| Fork bomb, CPU burn | `--pids-limit 128`, `--cpus 1`, per-language wall-clock budget (10 s; 30 s for Rust and Go, which compile), then `docker kill`. |
| Memory exhaustion | `--memory` = `--memory-swap` (128–512 MB by language), so an over-limit program is OOM-killed, never swapped. |
| Disk fill | Read-only root; `/tmp` is a 128 MB tmpfs gone with the container; `--log-driver none` so output is not also logged to disk. |
| Output flood | The runner relays at most 64 KB across stdout and stderr, then kills the program. |
| Many requests | API: 10 runs per minute per IP and 60 per minute site-wide (existing `RateLimiter`, keyed on Caddy's last `X-Forwarded-For` entry). Runner: at most `RUNNER_MAX_CONCURRENT` (2) containers; the rest get 503 "busy", never queue. Disconnects free the slot at once. Backstop: `RUNNER_DAILY_RUNS` (default 500) runs per UTC day across all visitors, then 429 until midnight, so many addresses cannot spend unbounded CPU. |
| Someone calls the runner directly | It listens only on the internal `runner` compose network (`internal: true`, no internet, shared with the API only) and requires `Authorization: Bearer RUNNER_TOKEN` (constant-time compare, 16+ characters or it refuses to start). |
| Compromised API → host | The API holds no Docker access, only the token. A stolen token lets an attacker run the *same* sandboxed containers with their own code (bounded by the limits above), not arbitrary Docker commands. |
| Compromised runner → host | **Reduced, not removed.** The runner reaches Docker only through `docker-proxy` (tecnativa socket proxy: container and image-inspect calls only; exec, volumes, networks, swarm answer 403). The proxy cannot read request bodies, so a runner that created a privileged container would still succeed; the Docker socket is root on the host. The runner is a small Rust binary that only ever builds the fixed `docker run` shape (user input is the stdin payload and a language enum, never an argument), in a read-only container with no capabilities and no internet. Filtering container-create bodies (refusing privileged, mounts) would need a custom proxy; do it if the site ever hosts other people's code. |
| Poisoned images | Images are pinned by tag in code and can be pinned by digest in `.env` (`RUNNER_IMAGE_*`); Rust deliberately follows `rustlang/rust:nightly-slim`, which the nightly timer re-pulls (the assistant's clippy, rustfmt and Miri use an image of our own, pinned to a dated nightly), and a post that must not drift can pin a dated tag such as `rustlang/rust:nightly-slim-2026-11-02`; `--pull never` stops a run from fetching anything; `deploy.sh` pulls them in the background. |
| Leftover containers after a crash | Every container is labelled `genuine.runner=1`; the runner removes strays at start. |

## Verification

- Unit tests (no Docker): the exact `docker run` flags per language (`sandbox.rs`: network none, read-only, caps
  dropped, no mounts or host namespaces, the script never contains the source), the service (401 without the secret,
  400 oversize, 503 when full, NDJSON framing), UTF-8 chunking, block lookup in the API, fence parsing and rendering,
  and for projects the tar writer (extracted with the system `tar`), project validation and the project script.
- `backend/crates/runner/tests/docker.rs` starts real containers and asserts the guarantees: no network, read-only
  root, user 65534, time limit, output cap, memory kill, and a Python project importing a sibling file. They are `#[ignore]` locally; CI runs them
  (`cargo test -p genuine-runner --test docker -- --ignored --test-threads=1`).

## Not built (decisions for the owner)

- **"Copy as gist" / playground link.** A new button on the code frame is a UI change with no board behind it, and a real
  gist needs a GitHub token. Needs a mockup from the owner first (a Rust-only "Open in Playground" link would need no token).
- **Editing before re-running** (the board's caption). It means running reader-supplied code, which turns the sandbox
  from "executes what the author published" into "free code execution for anyone", with the abuse and cost that
  implies. Doable behind the same limits plus the per-reader daily quota already in place; say the word.
- **Compile-time status line** ("compiled in 0.8 s"): the single duration shown covers compile and run together.
- Standard input, extra files, crates: a block is one self-contained file (Rust uses only `std`).
