# Agent architecture plan and checklist

Use cases: [AGENT-USE-CASES.md](AGENT-USE-CASES.md). Companion to [AGENT-COMPANION.md](AGENT-COMPANION.md) (the decision: Rust only, proposals not writes, project verdicts) and
ADR-110. This file is the build plan: one section per capability the owner listed, each with the chosen approach, where it
lives in our stack, and checklist items tagged by phase. Nothing here is built yet.

## 0. Ground rules this plan keeps

- **Rust, one binary** (ADR-013, ADR-026). The pure core becomes a workspace crate; the API keeps the adapters.
- **Opt-in and the monthly cap decide** (`AiFeatures`, `ai_usage::admit`). Nothing in this plan spends money without them.
- **No Docker socket on the API** (ADR-080/106). Anything that executes generated code goes through the runner service or
  the browser's sandboxed iframe, never the API process.
- **The API container has 256 MB** (`docker-compose.prod.yml`, ADR-101). Big values are streamed or stored by reference, never
  held in memory per run.
- **Migrations are additive** and numbered after the latest on master (0079 today; check, never fill gaps). New tables only.
- **New screens get a board first.** The run list, trace view, memory approvals, proposal inbox and agent settings do not
  exist on any `docs/redesign` board. P1 starts by drawing them (Editor, EditorParts and Settings boards are the base) and
  getting approval, then ports them 1-1 with the parity harness. Only the AI card (`.ai-card .ai-ins .ai-del .ai-acts`) exists.
- **No old styles.** UI uses the `k-*` kit and anneal patterns only.
- **Quality over quantity in tests** (CLAUDE.md): state machine, budget, policy, sanitizer, idempotency, replay. Not getters.

## 1. Phases at a glance

| Phase | Name | Outcome the owner can feel |
|---|---|---|
| **P0** | Spike | Three open technical questions answered; ADR-110 confirmed or amended. |
| **P1** | Harness core | The writer helper exists in the editor: reads the draft, proposes edits and metadata, every run is recorded, capped and stoppable. |
| **P2** | Context, memory, RAG | It remembers what you decided, copes with long drafts, and answers from the whole site. |
| **P3** | Design language and assets | Covers, SVG, blocks and presentation settings in the anneal style, each checked before you see it. |
| **P4** | Many agents | Model routing, sub-agents, a separate verifier, parallel candidates, caching and replay. |
| **P5** | Outside world | MCP in and out, web research, background wakeups, credential broker, tool discovery. |
| **P6** | Optional, high risk | Sandboxed widgets, tool synthesis, PRs for new components. Each needs its own ADR first. |

Each phase ships behind `AiFeature::Agent` (new, owner switch) and is useful alone. Checklist items are written
`- [ ] P1 …` so a thread can take all items of one phase and one section.

## 2. Tools

**Approach.** One registry. Each tool is a Rust type implementing a small trait: name, input type (serde with
`deny_unknown_fields`, JSON schema generated from it), output type, **effect class** (`Read`, `Propose`, `External`),
**site** (server or editor), timeout, output byte cap, idempotency mode. The "Never" actions (publish, delete, send, deploy,
keys) are not variants of the effect class, so they cannot be registered. The two tools that exist today
(`list_recent_posts`, `search_posts`) are adapted, not rewritten. Editor-site tools are described on the server and executed
in the browser, which answers over the tool-result endpoint.

**UI tools** (`ui.*`) are generated from the frontend action registry (§31); they are editor-side tools with a tier (view, draft edit, preference, publish-class) on top of the effect class.

**Lives in.** `backend/crates/agent` (trait, effect classes, registry type); implementations in `backend/src/infra/agent/tools/`;
editor executors in `frontend/lib/agent/tools/`.

- [ ] P1 `Tool` trait, effect classes, registry, schema generation, output caps
- [ ] P1 Read tools: `get_draft`, `get_selection`, `get_outline`, `read_post`, `search_posts`, `list_recent_posts`
- [ ] P1 Propose tools: `propose_edit`, `propose_metadata` (title, summary, tags, alt text)
- [ ] P1 Test: public registry contains no `Propose` or `External` tool (enumerating test)
- [ ] P3 `propose_cover`, `propose_block`, `propose_svg`, `propose_setting`, `describe_ui`, `list_cover_catalogue`, `get_theme_tokens`
- [ ] P5 `fetch_url`, `web_search`, MCP-provided tools

## 3. Skills

**Approach.** `SKILL.md` files (front matter name + description; Overview, When to use, Process, Red flags, Verification),
embedded in the binary. The prompt lists names and one-liners; `load_skill(name)` returns the body. Skills hold rules and
taste; the generated UI manifest (AGENT-COMPANION.md §4.4) holds facts. Starter set is in AGENT-COMPANION.md §4.6. A skill is data, so it is
reviewed in a PR like code and versioned: a run records which skill versions it saw.

**Lives in.** `backend/agent/skills/*.md` (include_str! at build), loader in `backend/src/infra/agent/skills.rs`.

- [ ] P1 Loader, `load_skill` tool, skill version recorded on each run
- [ ] P1 `voice` skill (from `docs/VOICE.md`) and `editor-review`
- [ ] P3 `genuine-design-language`, `cover-animations`, `svg-for-articles`, `article-blocks`, `design-critic`
- [ ] P3 CI check: every skill has a Verification section and the files it links to exist
- [ ] P4 Skills per role (designer, researcher) once roles exist

## 4. Harness

**Approach.** Functional core, imperative shell. The core is a pure reducer: `step(state, event) -> (state, Vec<Effect>)`.
Events: owner message, model chunk, model finished, tool result, tool failed, owner decision, tick, cancel. Effects: call the
model, run a tool, ask the editor, persist, stop. A driver in the API executes effects and appends every event to the log.
Because the reducer does no IO, the whole loop is unit-testable with fakes and replayable from the log (§19, §25).
Run state is an enum (`Queued`, `Running`, `AwaitingClientTool`, `AwaitingOwner`, `BudgetStopped`, `Done`, `Failed`,
`Cancelled`) so illegal transitions do not compile.

**Lives in.** `backend/crates/agent` (reducer, states, effects; no `sqlx`, `axum` or `rig`, enforced by its `Cargo.toml`);
driver in `backend/src/infra/agent/driver.rs`; HTTP in `backend/src/api/agent/`. Port traits: `ModelPort`, `ToolPort`,
`RunStore`, `Clock`.

- [ ] P0 Read ADK-Rust, Swiftide and AutoAgents as design references (checkpoints, pause and resume, guardrails, evals, WASM tool sandbox); record in ADR-110 what we take and what we reject. The harness is built in-house (AGENT-COMPANION.md §3.1)
- [ ] P0 Spike: can `rig-agent` 0.46 pause between tool calls, stream tool events, take cache markers? If not, driver calls `rig` completion directly (planned fallback)
- [ ] P1 `crates/agent` with reducer, states, effects; workspace member; no infra dependencies
- [ ] P1 Driver, NDJSON stream (same pattern as `companion.rs`), `POST …/tool_result`, `POST …/cancel`
- [ ] P1 State-machine tests: legal and illegal transitions, resume, cancel at every state
- [ ] P1 `AiFeature::Agent` in `domain/ai_features.rs`, switch in Settings → AI, `CallKind::Feature(Agent)` in usage
- [ ] P4 Role-specific prompts and registries (see §10)

## 5. Memory

**Approach.** Four tiers, all Postgres (details in AGENT-COMPANION.md §4.5): working (run log), site and article (draft +
retrieval), durable (`agent_memories`, owner-approved, scoped global/series/document), style sheet (always loaded, ≤2 KB).
The agent proposes memories; the owner approves. Recall is by scope first, then similarity. Past runs are searched with
Postgres full-text search. Reader helper has no server memory.

**Lives in.** Table `agent_memories`; `infra/agent/memory.rs`; approval card in the editor.

- [ ] P2 Migration `agent_memories` (text, scope, embedding vector(1024), state proposed/approved/rejected, source run, always flag)
- [ ] P2 `propose_memory` tool, approval UI, edit and delete UI
- [ ] P2 Recall step before each run: scope filter, top-k by similarity, hard token budget
- [ ] P2 Style sheet cap and "always" flag
- [ ] P2 Past-run search (FTS over run summaries)
- [ ] P2 Test: a rejected memory is never recalled; scope never leaks across documents

## 6. SDK

"SDK" has three meanings here and each is decided:

1. **Model provider SDK:** `rig-core`/`rig-agent` (already used). No per-vendor crate (ADR-025/026). Wrapped behind our `ModelPort`
   so the provider and `rig` itself can change without touching the core.
2. **Our own SDK:** the `crates/agent` crate for the backend, and `frontend/lib/agent/` (stream decoder, run reducer, tool
   executors, proposal state) for the editor. Same event types on both sides, generated from the Rust definitions (schema
   export), so the wire format cannot drift.
3. **Outward SDK:** the MCP server (P5). That is the only public integration surface; there is no Python or TypeScript SDK to maintain.
   Anthropic's Claude Agent SDK and the listed Python frameworks are not used (AGENT-COMPANION.md §3).

- [ ] P1 `ModelPort` over `rig`, with Anthropic and OpenAI-compatible adapters matching today's provider settings
- [ ] P1 Wire types exported as JSON Schema; frontend types generated from it; CI fails on drift
- [ ] P1 `frontend/lib/agent/` stream decoder and run reducer with Vitest
- [ ] P5 `rmcp` server (see §21)

## 7. Persistence

**Approach.** Event sourcing for runs: the append-only log is the truth, current state is a fold of it. Tables (all new):

| Table | Holds |
|---|---|
| `agent_runs` | id, role, state, document, owner, budget caps and spend, started/finished, stop reason, parent run, branched-from (run, seq) |
| `agent_steps` | run id, seq, kind (model request/response, tool call/result, hook decision, proposal, state change), payload (jsonb), usage, latency; unique (run id, seq) |
| `agent_artifacts` | handle, run id, kind, content (text or bytea), size, content hash, created; offloaded tool outputs, SVG, snapshots |
| `agent_proposals` | id, run, document, kind, payload, base revision and text hash, state (pending/accepted/rejected/stale), applied revision |
| `agent_memories` | §5 |
| `agent_ledger` | idempotency key, effect kind, state (intended/done/failed), result ref (§22) |
| `agent_cache` | key hash, response ref, model, prompt version, document revision, hits, expires (§20) |
| `agent_eval_cases`, `agent_eval_results` | §14 |

Retention: finished runs keep summaries; steps and artifacts older than a set age are pruned by the scheduler (like revision
pruning), except runs the owner pins. Stored text is secret-scrubbed first (§24). Migrations are additive; CI's migration
safety check applies as usual. Repository tests use `testcontainers` like `repo_integration.rs`.

- [ ] P1 Migrations: `agent_runs`, `agent_steps`, `agent_artifacts`, `agent_proposals`
- [ ] P1 `RunStore` Postgres adapter + integration tests (append, fold, resume, unique seq)
- [ ] P1 Retention job in the scheduler
- [ ] P2 `agent_memories`
- [ ] P4 `agent_cache`, `agent_eval_*`
- [ ] P1 `agent_ledger`
- [ ] P1 `docs/ARCHITECTURE.md` ER diagram updated in the same change as each migration

## 8. Performance

**Goal: as fast as the provider allows, and nothing of ours on the critical path.** Model time-to-first-token and
tokens per second belong to the provider and vary. What we control is everything around it: how soon the request leaves,
how much it carries, whether the answer is streamed through without waiting, and how fast an accepted change lands. So the
plan removes our time, shrinks the prompt (the biggest lever on provider latency after caching), hides the rest by
streaming and speculation, and **holds the result with regression gates**. All numbers below are **targets**; P0 measures
the real ones and writes them into a baseline file, because a number we guessed would only be a wish.

### 8.1 Latency budgets (targets, fixed in P0)

| Path | What is measured | Target | What we do about it |
|---|---|---|---|
| Send to request out | Owner presses send to the model request leaving the API, warm context, no compaction | ≤ 50 ms of our own time | Static prompt parts prebuilt and cached in memory; assembler is pure and O(history); client and TLS connection already warm (§8.3) |
| Stream added latency | Provider chunk in to browser byte out | ≤ 10 ms added per chunk (p95) | No buffering: flush per chunk, bounded channel, no gzip on the stream |
| Harness step | Reducer, policy, hooks, scrub, validate one step | ≤ 1 ms p95 excluding IO | Pure core; hooks are plain functions; benchmarked (§8.6) |
| Editor tool round trip | Server asks the browser (`get_selection`), browser answers | one network round trip + ≤ 10 ms | Executed locally against the editor session; answer posted at once |
| Server read tool | Retrieval or `read_post` | ≤ 100 ms p95 including the query embedding | Embedding cache and early embed (§8.4); index chosen by benchmark |
| Accept to applied | Click Accept to the change painted | ≤ 1 frame at the display rate (7 ms at 144 Hz) for a typical proposal | One ProseMirror transaction; diff precomputed while streaming; no layout thrash; time-based motion |
| Proposal first paint | First proposal text to the AI card, while the model is still streaming | as soon as the first argument chunk arrives | Incremental parse of the streamed tool arguments (§8.2) |
| Cache hit, public helper | Question to first byte on a cached answer | ≤ 100 ms | Exact and semantic cache (§20) |
| Inline ghost text | Key pause to first suggestion | provider TTFT plus ≤ 50 ms | Its own latency class: small tier, short prompt, prefix cache, aborted on the next keystroke |

### 8.2 Streaming everywhere

- Model to driver to browser with no stage waiting for the previous one to finish; the log write is write-behind and never blocks the stream.
- **Tool-call arguments stream too.** The editor parses the partial JSON of a `propose_edit` as it arrives, so the card
  shows the insertion growing (the Editor board's `.ai-ins`/`.ai-del`) instead of appearing after the last token.
- Proposals are applied as edit **operations** (block, hashed range, replacement), not whole-paragraph rewrites, so the model
  emits fewer output tokens: the other half of latency is output length.
- **Verify the path is unbuffered end to end:** the API (no response compression on NDJSON routes; `tower-http`'s gzip is
  enabled in the build), Caddy (flush immediately for the stream route), and the browser reader. A buffering proxy turns a
  fast stream into a slow one silently, so a test measures it (§8.6, B5).

### 8.3 Connections and warm paths

- **One long-lived HTTP client per provider** with HTTP/2 keep-alive and a connection pool, reused across runs, rebuilt only
  when the provider settings change. Today the provider client is chosen from stored settings per request; P0 checks whether
  that means a new TLS handshake each time and, if so, caches the client by a settings hash.
- **Connection pre-warm** at startup and after a settings change (one cheap request), so the first run does not pay the handshake.
- **Cache pre-warm** (optional, budgeted): when the owner focuses the agent panel, send the static prefix so the provider's
  prompt cache is hot before the first message. Only when the feature and budget allow; cancelled if unused.
- Skills, the UI manifest and the starter prompts are embedded in the binary: no disk reads on a run.
- Postgres: a reserved pool share for agent work (§23), prepared statements through sqlx's statement cache, batched multi-row
  step inserts, `(run_id, seq)` index. Durable writes happen at state changes (waiting, done, proposal created); per-chunk
  text is **not** persisted until the message completes, so a crash loses only a partial sentence.

### 8.4 Smaller, cached, parallel

1. **Prompt caching.** Order every request stable first: tool schemas, system prompt, style sheet, skill list; then recalled
   memories, history, the new message. Anything volatile goes last so the cached prefix stays valid. Record the provider's
   cache-read and cache-write token counts on every step and show the hit ratio in the trace view. Changing the tool set
   mid-run can invalidate a provider's cached prefix (P0 confirms for the provider in use), so tool activation (§27)
   happens at run start where possible, and appends otherwise.
2. **Smaller prompts.** Retrieval is a tool, not always-on context; skills load on demand; tool discovery keeps schemas
   short; oversize results become handles (§11); history compacts (§11).
3. **Model routing.** Small, fast tier for alt text, tags, summaries, ghost text, TL;DR, verifier first pass; main tier for the
   conversation; largest only when asked (§18). Where a provider offers a faster serving mode, it is a per-role setting.
4. **Parallelism.** Independent tool calls run together (§19). Hybrid search runs its vector and text queries concurrently and
   fuses in Rust. The **query embedding** is a network call and usually the slowest part of retrieval, so it is
   cached (an in-memory LRU; `moka` is already a dependency) and, for question-type requests, started in parallel with the
   first model request.
5. **Speculation.** Prefetch outline and neighbours when the draft opens (§19), candidates in parallel for assets, all
   budget-capped and cancelled on the next edit.
6. **Semantic and exact caches** for the public helper and deterministic jobs (§20).
7. **No blocking in async** (CLAUDE.md): sanitizer, large-document parsing and diffs run on `spawn_blocking` or in the browser.

### 8.5 pgvector and retrieval choices

The table `document_embeddings` already has an HNSW index (`vector_cosine_ops`, migration 0013) and 1024-d vectors.
Choices are made by benchmark, not by default:

- **Index vs exact scan.** At a few thousand chunks an exact scan is already fast and has perfect recall; HNSW pays off as the
  corpus grows. B4 measures both at 1k, 10k and 100k synthetic chunks and records recall@k and p95; we keep whichever the
  numbers favour at the current size and re-run when the corpus grows.
- **Filtered search.** Scope filters (published only for readers) combined with an approximate index can return too few
  rows, because filtering happens after the index scan. P0 checks the installed pgvector version for iterative scans; if
  absent, the fallbacks are an exact scan within the scope (cheap at this size), or a partial index per scope.
- **`hnsw.ef_search`** is set per query from the recall benchmark, not left at its default.
- **Size.** 1024 × 4 bytes is 4 KB a vector. If the corpus ever makes memory matter, half-precision storage (`halfvec`) halves
  the index. Not needed now; recorded so it is not rediscovered.
- Hybrid: vector and full-text/trigram queries concurrent, reciprocal-rank fusion, top-k small.

### 8.6 Benchmarks and regression gates

The project rules are: benchmarks are required, and WASM is never slower than JS. The editor codec already works this way
(`frontend/bench/editorCodec.mjs` exits 1 when slower than `editorCodec.baseline.json`; the backend has
`benches/content_pipeline.rs`). The agent follows the same pattern: a baseline file per benchmark, a failing exit when a run
is slower than baseline by more than a stated margin (median of several runs), and baselines change only in a PR that says why.

| # | Benchmark | Measures | Gate |
|---|---|---|---|
| B1 | Reducer + policy + hooks, per step | Harness overhead (Rust bench) | CI |
| B2 | Log append, batch and single | Write throughput and latency on a real Postgres (`testcontainers`) | CI |
| B3 | Context assembly at 20k and 100k tokens of history | Assembler and compaction cost | CI |
| B4 | Retrieval: vector, exact, hybrid at 1k / 10k / 100k chunks | p95 latency and recall@k | nightly or manual |
| B5 | Stream pass-through | Latency added per chunk through axum, with the real middleware stack and with gzip on (to catch buffering) | CI |
| B6 | SVG sanitizer and edit diff: native vs WASM vs JS, including pathological nesting | WASM never slower than JS; no quadratic blow-up | CI |
| B7 | Accept-to-paint in a real browser at 60, 120 and 144 Hz | Frame budget, dropped frames | nightly or manual (needs Chromium) |
| B8 | Recorded run replayed at a fixed token rate | End-to-end overhead for send, stream and finish | CI |
| B9 | N concurrent runs in a 256 MB container | Peak memory, added latency, and page-request latency while agent load runs | nightly or manual |
| B10 | Cache hit path | First byte on a cached answer | CI |

Any benchmark that runs more than a few minutes is a bug (project rule), so the CI ones are kept to seconds and the heavy
ones run on a schedule. **Live-model latency is not a gate** (provider variance would make it flaky); it is telemetry: every
step records time to first token, tokens per second, cache-read ratio and our own overhead, shown in the trace view and
exported through the existing Prometheus metrics (`axum-prometheus`, Grafana in `observability/`) so a slow week is visible.

- [ ] P0 Measure real latency, cost and overhead for a realistic run; write targets into baseline files
- [ ] P0 Check provider client construction per request, pgvector version and iterative scans, cache invalidation on tool-set change
- [ ] P1 B1, B2, B3, B5, B8 with baselines and a CI gate
- [ ] P1 Unbuffered stream verified through API, Caddy and browser (test, not assumption)
- [ ] P1 Long-lived provider client, connection pre-warm, write-behind step log
- [ ] P1 Per-step telemetry (TTFT, tokens per second, cache ratio, overhead) and Prometheus metrics
- [ ] P1 Static prefix ordering and cache-hit recording
- [ ] P2 B4 with the index-vs-exact decision recorded; query-embedding cache; early embed
- [ ] P3 B6 (sanitizer and diff, native vs WASM vs JS) and B7 (accept-to-paint); streamed-argument proposal cards
- [ ] P4 B9, B10; ghost-text latency class; routing and prefetch re-measured; results recorded in this file

## 9. RAG

**Approach.** Build on what exists: heading-first chunker, 1024-d embeddings, `rig-postgres` top-n search, re-embed on every
save (ADR-026/027). Changes, all driven by evals not taste:

- Retrieval becomes a **tool the agent chooses to call**, not always-injected context, so a run only pays for it when needed.
- **Hybrid** search: vector plus the existing full-text and trigram search (ADR-105), merged by reciprocal rank. Add a
  reranker only if an eval shows a gap.
- **Scope filter in the query**, not after: reader helper sees published posts only; writer helper also sees drafts.
- Citations carry the heading anchor (`[§ Heading]`, as the Companion does), so a claim can be checked.
- More corpora in the same store: the cover catalogue (`idea` strings), the UI manifest entries (§2, `describe_ui` by meaning),
  approved memories, and past run summaries.
- An embedding failure still degrades to "no context" (ADR-026 rule).

**Lives in.** `infra/embeddings_repo.rs`, `infra/ai/embeddings.rs` (extended), `infra/agent/tools/retrieval.rs`.

- [ ] P2 Retrieval tool with scope filter and heading anchors
- [ ] P2 Hybrid search with rank fusion; eval: hybrid beats vector-only on recorded owner questions
- [ ] P2 Corpora: memories, past runs
- [ ] P3 Corpora: cover catalogue, UI manifest
- [ ] P2 Reader helper retrieval over published posts (Companion "Not built" item)
- [ ] P2 Test: draft text never appears in a public retrieval

## 10. Multi-type LLM agents

**Approach.** Roles are configuration plus a registry, all running the same harness. A role = system prompt, skill list,
allowed tools, model tier, budget share.

| Role | Does | Tools | Default tier |
|---|---|---|---|
| Reader helper | Answers about the post and site | Read only | main |
| Writer helper | The conversation in the editor; plans and delegates | Read, propose, external | main |
| Designer | Produces covers, SVG, blocks, settings | `describe_ui`, catalogue, asset proposals | main (largest on request) |
| Verifier | Judges an artifact against a rubric, in fresh context (§16) | Read, `run_checks` | small or different provider |
| Researcher | Web and MCP reading, returns cited notes | External only | small |
| Librarian | Proposes memories from a finished run | `propose_memory` | small |

"Multi-type" also covers providers: roles pick from the providers Settings → AI already supports (Anthropic, OpenAI,
OpenAI-compatible), and embeddings stay separate (ADR-026). Tier names are settings, not model ids in code.

- [ ] P1 Role type with prompt, skills, registry, tier; writer and reader roles
- [ ] P4 Designer, verifier, researcher, librarian roles
- [ ] P4 Settings → AI: role to model table with a fallback model per role
- [ ] P4 Test: each role's registry is exactly what its definition lists

## 11. Context compaction and tool-output offloading

**Approach.** A **context assembler** builds each model request from a token budget, in this order: fixed prefix (system,
tool schemas, style sheet) → pinned items (the owner's goal, decisions, pending proposals; never compacted) → recalled
memories → loaded skills → recent turns verbatim → older turns as a summary. Compaction runs at a fraction of the window
using the small tier; **the summary is itself a recorded step**, so replay is deterministic. Tool outputs over a byte cap
are written to `agent_artifacts` and the model sees a **handle plus preview** (size, head, tail, shape); `read_artifact(handle,
range or query)` fetches pieces. Token counts come from provider usage when present and a conservative estimate otherwise.

**Lives in.** Budgeting logic in `crates/agent` (pure); persistence in `infra/agent/context.rs`.

- [ ] P1 Output cap per tool; oversize results become artifacts with a preview
- [ ] P1 `read_artifact` tool (range and search)
- [ ] P2 Context assembler with the ordering above and pinned items
- [ ] P2 Compaction step recorded as a step; replay uses the recorded summary
- [ ] P2 Test: pinned items survive compaction; assembled prompt never exceeds the budget

## 12. Isolated sandboxes and pass-by-reference handles

**Approach.** Two ideas, one rule.

- **Handles.** Large or structured values move by typed handle (`ArtifactHandle`, `ProposalId`, `DraftSnapshotId`), not by
  copy. `generate_svg` returns a handle; `propose_svg(handle)` uses it; the model never re-types 4 KB of SVG, which saves tokens and removes
  a class of copy errors. The draft is snapshotted at run start so every proposal's base is exact. Handles are scoped to a
  run and checked by the driver (a handle from another run is refused).
- **Sandboxes.** The API process never runs generated code. Browser-side: a sandboxed iframe (`sandbox="allow-scripts"`
  without `allow-same-origin`, its own CSP, `postMessage` only). Server-side execution (screenshots, code checks) goes to the
  existing runner service with no network, tmpfs, CPU and memory limits and a deadline, reached with the runner's bearer
  token. The Docker socket stays with the runner only.
- **Rule.** Anything the model produced is data until a validator (§25) accepts it.

- [ ] P1 Handle types and per-run scoping; artifacts table use
- [ ] P1 Draft snapshot at run start
- [ ] P3 Asset tools return handles; propose tools take handles
- [ ] P6 Sandboxed iframe widget host; runner job type for headless checks; ADR for each

## 13. Code-enforced permissions and stop rules

**Approach.** Policy is code, evaluated by the driver before every tool call, never by the prompt. It also enforces the **action tiers** of §31: publish-class and the agent's own settings have no tool, so there is nothing to authorize.
`authorize(run, role, tool, args) -> Allow | Deny(reason) | NeedsOwner`. Default deny. Inputs: role's allowlist, effect
class, whether untrusted content is in the run's context (§24), budget left, run state. A denial is returned to the model as
data (and counted for stagnation). **Stop rules** are an enum, each with a limit and a reason shown to the owner: max steps,
wall time, tokens, cents, consecutive tool errors, repeated identical call, no progress, cancelled, budget stopped.
`budget_stopped` is resumable after the cap is raised; the rest are final.

- [ ] P1 `Policy` with default deny and per-role allowlists; unit tests for each deny path
- [ ] P1 Stop rules enum with limits in Settings → AI; reason surfaced in the UI
- [ ] P1 `admit` before every model call (not once per run); test that a long run cannot overshoot the cap
- [ ] P1 Owner Cancel stops the stream and the run
- [ ] P1 Audit-log events for run start, stop, accept (ADR-090)
- [ ] P5 Policy inputs for untrusted-content provenance

## 14. Flight-recorder tracing and regression evals

**Approach.** `agent_steps` is the flight recorder: for every model call the prompt parts (as hashes and artifact
references), model, parameters, response, usage, latency; every tool call with args, result reference and policy decision;
every hook decision; every state change. Redacted before writing (§24). A **trace view** in Settings → AI lists runs and
shows the timeline of one (board first, see ground rules). `tracing` spans mirror it for the existing logs.
**Evals:** a small set of recorded owner tasks (`agent_eval_cases`: input draft, task, expected properties). Two modes:
(a) **offline replay** in CI with recorded model responses, to catch changes in the loop, policy, validators and prompts' assembled
structure, fast and free; (b) **live run** triggered by the owner or a manual workflow, to compare models and prompts,
costing real money and capped. Graders are deterministic first (schema valid, sanitizer passes, within length, citations
exist, no forbidden tool), an LLM judge only for tone.

- [ ] P1 Step schema complete enough to replay; redaction hook
- [ ] P1 Trace view board (approval), then run list and timeline UI
- [ ] P1 Five to ten eval cases and the offline replay runner in CI
- [ ] P4 Live eval run with its own cap; results table and comparison view
- [ ] P4 Eval case capture: "save this run as a test" button

## 15. Checkpointing and time-travel rollback

**Approach.** Because state is a fold of the log, every step seq is a checkpoint. `fork_run(run, seq)` creates a new run
sharing the log up to that point. The trace view offers **Branch from here**, optionally with an edited tool result or
instruction, which is also how evals are debugged. Document rollback is separate and uses what exists: nothing a run proposes
touches the draft until accepted, `agent_proposals` records the revision created on accept, and **Undo this** restores the
revision before it (revision history, ADR-087).

- [ ] P1 Log is the single source; `fold` is a tested pure function
- [ ] P1 Proposal records applied revision; Undo restores the prior one
- [ ] P4 `fork_run`, Branch from here UI
- [ ] P4 Test: forked run reproduces state at the chosen step

## 16. Verifier-in-the-loop separation

**Approach.** Generation and judging never share a context. After a proposal is produced, a **verifier** runs in a fresh run:
it gets the artifact, the request and the rubric, not the generator's reasoning. Order: **deterministic checks first** (codec
parse, sanitizer, cover schema, contrast ≥ tokens' rule, size limits, links exist, headings exist), then the LLM critic
(`design-critic`, `editor-review` rubrics), ideally a different model or tier. A failure goes back to the generator as
structured findings, at most two rounds; after that the proposal is shown with the open findings flagged, not hidden.
Visual checks (render at 390, 820, 1440; light and dark; reduced motion) need a headless browser, which is runner work (P6).

- [ ] P3 Deterministic verifier set, shared by the verifier role and the pre-card gate
- [ ] P4 LLM verifier role, rubric skills, two-round repair loop, findings on the card
- [ ] P4 Eval: verifier catches seeded defects (bad contrast, overflow, broken directive)
- [ ] P6 Screenshot critique through the runner

## 17. Loop and stagnation detection

**Approach.** Deterministic detectors in the driver, so no model decides whether it is stuck: the same tool with identical
canonical arguments 3 times; an A-B-A-B alternation; N steps with no new artifact, proposal or new tool-result hash; the same
text range proposed 3 times; tokens growing without new outputs. First hit: one system nudge recorded as a step. Second:
stop with reason `stagnation`, with the repeated pattern shown. Thresholds are settings with defaults chosen from replay evals.

- [ ] P1 Detectors in `crates/agent` (pure) with table tests, including near-misses that must not trigger
- [ ] P1 Nudge then stop behaviour and UI reason
- [ ] P4 Tune thresholds on recorded runs

## 18. Sub-agent spawning and model routing

**Approach.** A sub-agent is a **child run**: own context, restricted registry, a **slice of the parent's budget**, returns a
handle and a short summary, never its transcript. Depth 1 in v1 (a sub-agent cannot spawn). Concurrency limited (§22).
Routing is deterministic: the entry point knows the task (alt text, tags, summary → small; open conversation → main;
"design this" → largest only on the owner's press). Escalate one tier when the verifier fails twice. A fallback model per
role handles provider outages. No LLM router in v1: it adds cost and a failure mode for choices we already know.

- [ ] P4 Child run type, budget slicing, handle return, depth limit
- [ ] P4 Routing table and escalation rule in settings
- [ ] P4 Test: child cannot exceed its slice; parent stops when its budget is gone; depth limit enforced

## 19. Speculative and parallel branch execution

**Approach.** Three uses, all budget-bounded and cancellable with `CancellationToken` (structured concurrency):
- **Parallel reads:** independent read-only tool calls from one model turn run together and join.
- **Best-of-N candidates:** for assets, generate N (say 3) candidates in parallel with small or varied settings, run the
  deterministic verifier on each, rank, show the best (others behind "more"). Cost of every branch counts; the run's
  budget is split up front.
- **Speculative prefetch:** when the editor opens a draft, precompute cheap things (outline, nearest posts) so the first
  question is fast. Only if the feature and budget allow, cached by draft hash, cancelled on the next edit.

- [ ] P1 Parallel read-only tool execution with join and per-call deadlines
- [ ] P4 N-candidate generation with verifier ranking and split budgets
- [ ] P4 Prefetch with cache and cancellation
- [ ] P4 Test: cancelling a run cancels all branches and records their spend

## 20. Semantic caching and deterministic replay

**Approach.** Layers, in order of safety:
1. **Provider prompt cache** for the static prefix (cost, no correctness risk).
2. **Exact cache** keyed by a hash of (model, prompt version, rendered prompt, tool schemas, document revision) for
   deterministic jobs at low temperature: alt text, summary, tags for an unchanged draft or image.
3. **Semantic cache** only for the **public reader helper**, only for ask and TL;DR on a published post, keyed by the
   post's revision, hit above a high similarity threshold, with a TTL, never for the writer helper. It protects the owner's
   money from repeated public questions. Needs an eval for false hits before it is switched on; the threshold is a setting.

**Replay:** `ReplayModel` implements `ModelPort` from recorded steps; replayed tool calls return recorded results and **do
not re-run effects** (ledger, §22). Used by CI evals, by Branch from here, and for reproducing a bad run.

- [ ] P1 `ReplayModel` and replay driver mode (needed by P1 evals)
- [ ] P4 Exact cache in `agent_cache`, with invalidation by document revision and prompt version
- [ ] P4 Semantic cache for the reader helper behind its own switch, with a false-hit eval
- [ ] P4 Test: a cache hit never crosses documents or revisions

## 21. Async event-driven wakeups

**Approach.** Runs can wait without holding a connection or a task: `AwaitingOwner` and `AwaitingClientTool` persist and wake
on an event; a run can also be started by an event. Events live in an `agent_events` table consumed by a worker with
`FOR UPDATE SKIP LOCKED`, the same shape as the transactional outbox (`infra/outbox.rs`) and scheduler (`infra/scheduler.rs`),
with a `CancellationToken` for shutdown. Wake sources: owner accept/reject, editor tool result, a timer, and content events
(a post published, a comment arrived, a draft idle for a day). **Background runs are opt-in per trigger, have their own
smaller cap, and only ever produce proposals in an inbox**, never applied changes. Existing "This week" brief and reply
drafts can move onto this later.

- [ ] P1 Persisted waiting states and resume on tool result and owner decision
- [ ] P5 `agent_events` table and worker; timer and content-event triggers
- [ ] P5 Proposal inbox UI (board first); per-trigger switches and background cap in Settings → AI
- [ ] P5 Test: a crash between claim and finish redelivers once, and the ledger prevents a duplicate effect

## 22. Idempotency keys and side-effect ledger

**Approach.** Every effectful call has a key: `(run, step seq, call index)`, or a client key on endpoints the editor calls.
The driver writes a ledger row **intended** before the effect and **done** after, in the effect's own transaction where one
exists. On retry, resume or replay the ledger answers: done (return the recorded result), intended (reconcile, then finish),
absent (run it). It covers creating a proposal, proposing a memory, external fetches that must not repeat, and later the
GitHub PR and any MCP call that writes. Accept and reject are idempotent by state check plus an idempotency header. Reads
are not ledgered.

- [ ] P1 `agent_ledger` with unique key; driver wrapper for effectful tools
- [ ] P1 Accept and reject idempotent endpoints
- [ ] P1 Test: retrying a step twice creates one proposal; crash after intent, before done, reconciles
- [ ] P5 Ledger for external and MCP writes

## 23. Backpressure and resource quotas

**Approach.** Limits at every queue, sized for a 256 MB container on a shared VM:
- A global **semaphore on concurrent runs** (writer and reader pools separate, small), then a clean `429` with `Retry-After`.
- The NDJSON stream uses a **bounded channel**; a slow or gone client cancels the run instead of buffering.
- Per-run tool concurrency; per-tool deadlines; per-domain token bucket for outbound fetches.
- Per-user and per-IP daily caps (reader limits exist: 8 a minute, 80 a day); background caps separate (§21).
- A **reserved DB pool share** so agent work cannot starve page requests.
- Artifacts stream to and from Postgres; no run holds more than a small fixed buffer in RAM.
- The monthly cap is the last backstop (§13).

- [ ] P1 Concurrency semaphore, bounded stream channel, per-run caps
- [ ] P1 Pool reservation and a test that saturated agent work leaves page requests answering
- [ ] P2 Public helper global cap and queue depth
- [ ] P5 Outbound per-domain buckets
- [ ] P1 Memory check: run a long session under the container limit and record the peak

## 24. Credential brokering and secret scrubbing

**Approach.** The model never sees a secret and no tool takes one as an argument. A **`CredentialBroker` port** resolves a named
credential at execution time inside infra (provider key, GitHub token for PRs, an MCP server's bearer token, Firecrawl key),
with a scope per tool and no logging of the value. Storage stays as today: sealed in settings (`secret_box.rs`, ChaCha20-Poly1305),
env override, masked on the way out. A **scrubber** runs as a deterministic hook on everything that leaves or is stored:
prompts, tool results, traces, proposals, logs. It matches known key shapes and, exactly, **every secret value the broker
holds** (multi-pattern match), replacing with `[secret:name]`. Our MCP server's tokens are hashed at rest, scoped to
read-and-propose, expiring and revocable. The deploy agent, runner token and anything on the host have no credential name the
agent can ask for.

**Untrusted content** is a related rule: text fetched from the web, comments and guestbook notes is wrapped and tagged, and the
policy (§13) knows a run has seen it, so proposals made after it carry that provenance on the card.

- [ ] P1 Scrubber hook on stored steps and traces (provider key is the first secret)
- [ ] P1 Test corpus: known key formats, split across chunks, in tool results; zero leaks in stored steps
- [ ] P5 `CredentialBroker` port and adapter over sealed settings; per-tool scopes
- [ ] P5 MCP server tokens: hashed, scoped, expiring, revocable, shown once
- [ ] P5 Untrusted-content wrapper and provenance on cards

## 25. AST and schema-level input validation

**Approach.** Validate structure, never strings.
- **Tool arguments:** serde types with `deny_unknown_fields` and domain newtypes (`Slug`, `DocumentId`, `CoverSpec`) so a bad id
  cannot be constructed. Failures return a structured error with a JSON pointer, so the model can repair itself (§26).
- **Markdown and directives:** parsed with the project's own parser (comrak AST, `genuine-render`); a proposal may contain only
  allowed node kinds; the WASM codec round-trip must succeed.
- **SVG:** parsed as XML and walked against an element and attribute allowlist (no scripts, `foreignObject`, event
  attributes, external references; `style` limited to token variables; size and node caps; `title` and `desc` required).
  Lives in `genuine-render` so the editor (WASM) and API run identical code, and gets its own directive: `:::svg` stays an
  owner-authored passthrough.
- **Edits** are operations on a block and a hashed range, not free text diffs, so a stale base is detected exactly.
- **URLs** parsed and allowed by rule; fetching uses the hardened fetcher (ADR-094).
- **No model-written SQL**, ever; data questions use fixed query tools.

- [ ] P1 Argument types and structured validation errors for every P1 tool
- [ ] P1 Edit operation type with base hash; stale detection test
- [ ] P3 SVG sanitizer in `genuine-render`, native and WASM, hostile-input corpus
- [ ] P3 New sanitized SVG directive and its renderer
- [ ] P3 Directive allowlist for proposals using the comrak AST
- [ ] P5 URL policy shared by `fetch_url` and the MCP client

## 26. Deterministic hooks and error recovery

**Approach.** **Hooks** are ordinary Rust functions registered in code at fixed points: before model, after model, before tool,
after tool, on proposal, on stop. They run in a fixed order, are deterministic, and can allow, block or rewrite (scrub secrets,
truncate, validate, audit, count). The model cannot add or remove them. **Errors** are classified:

| Class | Example | Handling |
|---|---|---|
| Transient provider | 429, 5xx, timeout | Retry with backoff and jitter; reuse `AiRateLimited`; a second model after repeated failure |
| Bad model output | Malformed tool arguments | Structured error back to the model, at most two repairs, then stop |
| Tool failure | Fetch refused, retrieval empty | Returned to the model as data |
| Policy denial | Tool not allowed | Returned as data, counts toward stagnation |
| Fatal | Store unavailable, cap spent | Stop with a reason (`BudgetStopped` if the cap) |

Retries are safe because of the ledger (§22).

- [ ] P1 Hook points and registration; scrub, truncate, audit hooks
- [ ] P1 Error classes, retry policy, repair limit
- [ ] P1 Test: retries use the ledger; repair stops after two tries
- [ ] P4 Fallback model per role

## 27. Just-in-time tool discovery and synthesis

**Approach.** **Discovery:** the model starts with the few core tools plus `search_tools(query)`. Every tool's name and one-line
description is embedded; `search_tools` returns the best few with schemas and **activates** them for that run. Keeps the
prompt short as the registry (and MCP tools) grow. **Synthesis**, in order of safety, and only the first is planned:
1. **Recipes:** a composite tool is a declarative pipeline over existing tools (JSON: steps, handle wiring). It is validated
   against the registry's schemas, runs through the same policy and ledger, and is stored only after the owner approves it.
   No new capability is created, only a saved combination.
2. **Code tools in a sandbox** (runner, no network, owner-reviewed): P6, own ADR.
3. **A pull request** adding a real Rust tool, reviewed and tested like any change. Not runtime.
The agent never gains an effect class it was not built with.

- [ ] P5 Tool embeddings, `search_tools`, per-run activation
- [ ] P5 Recipes: schema, validator, owner approval, saved list
- [ ] P5 Test: a recipe cannot use a tool its role may not use
- [ ] P6 Sandboxed code tools (ADR first)

## 28. What is scoped out, and why

Nothing the owner asked for is dropped; it is phased. These are the things **not in the plan**, each with the reason, so the
omission is a decision and not an oversight.

| Not planned | Why | What would bring it back |
|---|---|---|
| Tools for publish, unpublish, delete, schedule, send newsletter, deploy, keys, host access | Permanently out by design: the agent cannot be tricked into what it cannot call. | Nothing. The owner does these. |
| Changing the running app's **code** live (driving the UI through actions is in scope, §31) | There is no undo for it. Presentation settings and agent-drafted PRs cover the need. | A rollback design and its own ADR (P6). |
| Raster image generation for header images | A second provider and bill, and output that will not match the design language. Animated SVG and the 349-entry cover catalogue fit the brief. | The owner says yes: becomes a P6 item with its own cap. |
| Per-reader server memory for the reader helper | Readers have no identity (ADR-081 is only proposed) and the privacy rule is that nothing else about the reader leaves. | ADR-081 accepted. |
| A Python service, PyO3, or any listed framework as a dependency | Decided in AGENT-COMPANION.md §3 and §6. | A capability with no Rust equivalent that is worth a service. |
| The agent rewriting its own memory or skills unreviewed (Hermes style) | One author, one site: a silent wrong memory costs more than a repeated question. Memories are proposed and approved. | Never by default. |
| Scraping logged-in social sites with the owner's cookies (Agent-Reach) | Credential risk and terms-of-service risk for a writing assistant. | Nothing. |
| In-browser or on-device models for ghost text | Download size, quality and battery. A small hosted model with a prefix cache is fast enough to start with. | B7-style measurement showing a hosted small model misses the ghost-text budget. |
| Fine-tuning a model on the owner's writing | No data volume to justify it; memories, style sheet and retrieval cover voice. | A large corpus and a measured gap. |
| Multi-user sessions and shared agent runs | The site has one author. | A second author. |
| Fully autonomous background editing | Background runs only produce proposals in an inbox (§21). | Never without owner approval per proposal. |

## 29. Master checklist by phase

Tick items here as threads finish them; the sections above are the detail.

**P0 Spike**
- [ ] Rust agent crates read as references; what we take and reject recorded in ADR-110 (§4)
- [ ] Performance baselines, provider client, pgvector and cache questions (§8)
- [ ] `rig-agent` pause, stream and cache-marker questions answered (§4)
- [ ] Cost, latency and overhead measured (§8)
- [ ] `rmcp` licence confirmed (before P5)
- [ ] ADR-110 updated with the findings

**P1 Harness core**
- [ ] Boards drawn and approved for runs, trace, proposals and settings (ground rules)
- [ ] `crates/agent`: reducer, states, effects, policy, stop rules, stagnation detectors (§4, §13, §17)
- [ ] Tools: trait, registry, read and first propose tools, output caps, handles (§2, §11, §12)
- [ ] Persistence: runs, steps, artifacts, proposals, ledger, retention (§7, §22)
- [ ] Driver, stream, tool-result, cancel; `AiFeature::Agent`; budget before every call (§4, §13)
- [ ] Hooks, scrubber, error classes (§24, §26)
- [ ] Backpressure and quotas (§23)
- [ ] Recorder, replay model, first evals in CI (§14, §20)
- [ ] Proposal cards and undo in the editor (§15)
- [ ] `voice` and `editor-review` skills (§3)
- [ ] Parallel read-only tool calls (§19)
- [ ] UI action layer core: registry, snapshot, editor core on actions, tier policy (§31)
- [ ] Presence board approved; banner, ring, streamed edits, reduced-motion path (§32)
- [ ] Performance: unbuffered stream, warm client, write-behind log, telemetry, B1 B2 B3 B5 B8 gates (§8)

**P2 Context, memory, RAG**
- [ ] Context assembler and compaction (§11)
- [ ] Memories with approval; style sheet; recall; run search (§5)
- [ ] Hybrid retrieval tool; reader helper retrieval; scope filter tests (§9)
- [ ] Public helper global cap (§23)
- [ ] Auto-apply mode with run snapshot and Undo run (§31)
- [ ] Retrieval benchmark B4, query-embedding cache, early embed (§8)

**P3 Design language and assets**
- [ ] UI manifest generator with CI staleness check; `describe_ui` (§2, §9)
- [ ] Design skills (§3)
- [ ] SVG sanitizer, directive allowlist, new SVG directive (§25)
- [ ] Cover, block, SVG and setting proposals with handles (§2, §12)
- [ ] Deterministic verifier set (§16)
- [ ] Explorer, code-project, references, reader and preset actions; action lint (§31)
- [ ] Ghost cursor, FLIP moves, dwell queue, Fast setting, B7 agent-sequence case (§32)
- [ ] B6 and B7 gates; streamed-argument proposal cards (§8)

**P4 Many agents**
- [ ] Roles, routing table, fallback models (§10, §18, §26)
- [ ] Child runs with budget slices (§18)
- [ ] LLM verifier and repair loop (§16)
- [ ] Candidates in parallel, prefetch (§19)
- [ ] Exact and semantic caches (§20)
- [ ] Fork and Branch from here; live evals; "save as test" (§14, §15)
- [ ] Tuned stagnation thresholds (§17)
- [ ] Run programs on drafts, create and fix code and tests, indicative benchmarks (§31, AGENT-USE-CASES.md)
- [ ] B9 and B10; ghost-text latency class; re-measure and record (§8)

**P5 Outside world**
- [ ] Credential broker; MCP token model (§24)
- [ ] `rmcp` server and client with allowlist (§6, §2)
- [ ] `fetch_url`, `web_search`, URL policy, per-domain limits (§23, §25)
- [ ] Events, background triggers, inbox (§21)
- [ ] Tool discovery and recipes (§27)
- [ ] WebMCP shim behind a flag (AGENT-COMPANION.md §4.9)
- [ ] T3 "prepare" actions: the owner presses the final button (§31)

**P6 Optional, each with an ADR**
- [ ] Sandboxed iframe widgets (§12)
- [ ] Runner jobs: screenshots, code checks, Run on a code project (§12, §16, §31)
- [ ] Sandboxed code tools (§27)
- [ ] Agent-opened PRs for new motifs and UI

## 30. Risks and what would change the plan

- **`rig-agent` cannot pause or cache:** the driver calls completion directly; the plan holds.
- **256 MB is too tight with concurrent runs:** lower the semaphore, raise the limit with the VM, or move artifacts to disk. Measure in P1.
- **Evals cost too much live:** keep offline replay as the CI gate and run live evals only on request.
- **Semantic cache false hits:** ship it off by default behind its own switch; remove it if the eval fails.
- **The owner wants live app edits:** needs its own ADR and a rollback story that does not exist yet (see AGENT-COMPANION.md §4.8).

## 31. UI action layer

**Approach.** One **action registry** in `frontend/lib/actions/` that the UI itself uses (buttons, menus, shortcuts, ⌘K) and the agent
uses through generated `ui.*` tools. Each action: id, JSON-schema input, **tier** (T0 view, T1 draft edit, T2 preference, T3
publish-class), `enabled(state)`, `run`, `undo`, and a presence hint (target and effect). `ui.snapshot` gives the agent the
structured state (panels, tabs, selection, block tree, explorer tree, enabled actions). Schemas export at build so the
backend registers the tools; a CI lint and a unit test keep every control and action in the registry. Full diagrams and the tier
table are in AGENT-ARCHITECTURE.md §10, including the **owner decisions** where "any edit a user can do" meets the safety rules
(T3 actions, published posts, auto-apply, site-wide appearance, moderation, self-modification).

**Lives in.** `frontend/lib/actions/` (registry, dispatch, snapshot), actions registered next to each surface
(`components/editor/…`, the explorer, references, reader controls, presets), schema export script, backend `ui.*` tool shims in
`infra/agent/tools/ui.rs`, policy tiers in `crates/agent`.

- [ ] P1 Registry, `dispatchAction`, tier gate, `ui.snapshot`, schema export, backend `ui.*` tool shims
- [ ] P1 Move the editor core onto actions: formatting, block insert, move and delete, panels, tabs, find, outline, metadata fields (about 25 actions); retire the `editor-command` and `editor-insert` window events in favour of dispatch
- [ ] P1 Policy: tiers enforced in code; T3 and Never have no registered agent tool; test that enumerates them
- [ ] P2 Auto-apply mode: snapshot revision at run start, grouped undo, **Undo run**, drafts only, off by default
- [ ] P3 Explorer and code-project actions (new, rename, move with step paths rewritten, set entry, add step from selection, import), references editor, reader view actions, presets and comfort settings
- [ ] P3 CI lint: interactive controls must dispatch an action; unit test: every action has schema, tier, `enabled`
- [ ] P3 Add "register your actions" to the PR checklist and CLAUDE.md
- [ ] P5 WebMCP shim registers the same registry
- [ ] P5 T3 "prepare" actions (owner chose this 2026-12-13): open the publish, schedule, delete or send dialog with checks run and fields filled; the final button stays the owner's. The agent has no tool that executes them
- [ ] P4 `run_code` for a code block in a draft (single file) through an admin-only runner path with quotas; runner test modes (Rust `--test`, `unittest`, `node:test`); fix-and-rerun loop with the runner as verifier
- [ ] P6 Run on a multi-file code project through the runner service with quotas

## 32. Agent-driven motion

**Approach.** Make the agent's work visible and pleasant, with the repo's motion rules (time-based, only `transform` and `opacity`,
`data-motion="reduce"` honoured, existing kit classes). Layers: free animations because the agent uses the same handlers as the
owner, a **presence banner** with Pause, Stop and Undo run, a **target ring**, an optional **ghost cursor**, streamed `.ai-ins`
and `.ai-del`, block insert and delete and FLIP moves, explorer row animations, preference bumps. One **action queue with
dwell** paces it and batches when long; a **Fast** setting skips it. The owner can always pause, and typing in an area makes the
agent yield. Details in AGENT-ARCHITECTURE.md §11.

**Lives in.** `frontend/lib/agent/presence.ts` (queue, dwell, ring, cursor), `components/editor/agent/Presence*.tsx`,
styles in `_motion.scss` and `_editor.scss` using existing tokens, announcements through the existing live-region helper.

- [ ] P1 **Board**: presence banner (running, paused, stopped), target ring, cursor, text, block, explorer and preference states; light, dark, 390 px; approved before building
- [ ] P1 Banner with Pause, Stop; target ring; streamed `.ai-ins` and `.ai-del`; reduced-motion path; live-region announcements
- [ ] P2 Undo run animation; yield-on-owner-input
- [ ] P3 Ghost cursor, block insert, delete and FLIP move, explorer row animations, preference bump, action queue with dwell and batching, **Fast** setting
- [ ] P3 B7 case: recorded 30-action sequence at 60, 120 and 144 Hz with a dropped-frame limit
- [ ] P3 Parity harness entries for the new states
