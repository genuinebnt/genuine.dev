# Agentic writing and reading companion — decision doc

Status: **proposed** (ADR-110), 2026-12-13. Research and design only; nothing here is built.
The full build plan, one section per capability with phased checklists, is [AGENT-PLAN.md](AGENT-PLAN.md); this file is the decision and the reasoning.
Extends the AI that exists today: the reader Companion ([COMPANION.md](COMPANION.md), ADR-086), the editor AI tab,
⌘K Ask (ADR-026), cover suggestion (ADR-093), and the budget and opt-in rules in `backend/src/api/ai/`.

## 1. What the owner asked for

A second helper, beside the current AI, that works with the owner while they write and with readers while they read:

- Knows the article being written and the rest of the site.
- Understands the editor and reader UI and every block the editor can place.
- Proposes UI/UX edits in the reader and editor windows.
- Writes code and SVG for editor items, header images, title-window (cover) animations and interactive elements,
  in the genuine.dev / anneal design language.
- Edits pages on the owner's behalf, using web-MCP style tools.
- Has memory, so it stops re-asking things the owner already decided.

## 2. Recommendation in one page

| Question | Decision |
|---|---|
| Language boundary | **Rust only, inside the existing API binary.** No Python service, no PyO3. |
| Harness | A thin agent loop we own (written in-house; ADK-Rust, Swiftide and AutoAgents are design references, §3.1), written as a state machine persisted in Postgres, on top of `rig-core`/`rig-agent` (already in `Cargo.toml`) for providers, streaming and tool schemas. |
| Memory | Postgres only: run log, existing `document_embeddings` (pgvector), a new owner-approved `agent_memories` table, and a short always-loaded style sheet. |
| Tool layer | One typed tool registry. Tools run on the server or in the owner's editor. The same registry is later exposed as an MCP server (`rmcp`) and, behind a flag, as WebMCP tools. |
| Safety | The agent **proposes**, the owner's editor **applies**, one click, undoable. Publish, delete, send, deploy and settings that hold secrets have no tool at all. Everything the model generates passes a schema or a sanitizer before it can reach a page. |
| Speed | Latency budgets, streaming end to end (including tool-call arguments), warm connections, prompt caching, small-model routing, parallel and speculative work, and **benchmark gates in CI** (WASM never slower than JS). Model time is the provider's; everything else is ours to remove. [AGENT-PLAN.md §8](AGENT-PLAN.md) |
| Cost | Every model call goes through the existing `ai_usage::admit`; each run has step, token and cents caps; prompt caching on the big static prompt; a cheap model tier for small steps. |
| Listed projects | **Adopt nothing as a runtime dependency.** Take ideas from six, use `agent-skills` for our own dev workflow, skip the rest. Detail in §6. |
| New dependencies | `rmcp` (official Rust MCP SDK) in phase 4. Everything before that uses crates already in the tree. |

## 3. Why Rust only (the Python / PyO3 question)

The decision follows from constraints already in this repo, not from taste.

**What we have.** `rig-core` 0.46 and `rig-agent` 0.46 run the Cmd+K agent with tools today
(`backend/src/infra/ai/tools.rs`, `chat_complete_with_tools`). pgvector retrieval, the monthly cap
(`ai_usage::admit`), per-feature opt-in (`AiFeatures`), per-IP limits, NDJSON streaming (`companion.rs`), the audit
log (ADR-090) and an SSRF-hardened fetcher (ADR-094) are all in Rust and wired. ADR-025 and ADR-026 already ruled out a
LangChain/LangGraph sidecar for the same reasons below, and nothing in the owner's list changes them.

| Option | What it costs | What it buys | Verdict |
|---|---|---|---|
| **Rust only** | Write the loop and tool registry ourselves (a few hundred lines; most pieces exist). | One binary, one deploy, one auth and budget path, one test setup (`testcontainers`). Fits the modular monolith (CLAUDE.md "Avoid: microservices"). | **Recommended** |
| **Python sidecar** (LangGraph, Agent SDK, Hermes…) | A second service, image, language, dependency tree and update stream on the shared VM; a new auth boundary API↔agent; budget and audit logic duplicated or called back over HTTP; two failure modes per request. | Mature checkpointing and a bigger ecosystem. | Not worth it: we need maybe five hundred lines of loop, and the hard parts (budget, approval, validation) must live next to the data anyway. |
| **PyO3** (Python embedded in the axum binary) | Interpreter inside the API process: GIL against tokio, a native build and wheel matrix in CI, bigger image, Python crashes and memory inside the process that serves readers. | Python libraries without a second service. | Worst of both. The libraries it would unlock are the ones we are skipping. |
| **Claude Agent SDK** | Python and TypeScript only; it drives the Claude Code binary as a subprocess with built-in Bash and file tools, local filesystem and sessions. | Best-in-class loop, hooks, subagents, MCP, skills. | Wrong shape for a server: we would have to strip its tools, run a Node subprocess next to the API, and lock to one vendor while Settings → AI lets the owner pick the provider. Its design is worth copying (hooks, permission modes, subagents, skills as files). Use the Claude API's tool use through `rig` instead. |

### 3.0 Built to be reused (owner, 2026-12-13)

The harness is not "code inside the API". It is app-agnostic crates (domain, ports, runtime, adapters, testkit) that another app can
depend on, with genuine.dev as the first host that supplies tools, specs and policy. The crate map, the rules that keep domain and
infrastructure apart, and the three-stage distribution plan are in AGENT-PLAN.md §33 and AGENT-ARCHITECTURE.md §13.

### 3.1 Rust-native agent crates (checked after the first draft)

The first draft said little in Rust covers the harness. That was too strong: there are Rust agent frameworks, mostly young.
Facts below come from each project's README and two 2026 survey articles (stored copies read Dec 2026); I did not run any of them.

| Crate | What it offers | Licence, size signal | Read |
|---|---|---|---|
| **Rig** (`rig-core`) | Providers, tools, streaming, vector stores, MCP bridge | Already in our tree | The mature one. A library, not a harness. Keep. |
| **ADK-Rust** | 51 crates: sessions (Postgres included), memory, graph workflows with checkpoints, durable resume, human-in-the-loop interrupts, guardrails with PII redaction, MCP on `rmcp`, evals, a REST/SSE server with approvals | Apache-2.0, about 800 stars, one organisation | Covers most of AGENT-PLAN on paper. Young, and large: its session and state types would sit beside our own Postgres schema, budget gate and ledger. |
| **Swiftide** | Agent harness, tool calling, task graphs, parallel tasks, pause for human approval and resume, RAG indexing pipelines | Not read | Closest to "the loop and the RAG pipeline". Worth reading for the pause-and-resume design. |
| **AutoAgents** | Actor-based multi-agent, memory, WASM-sandboxed tool execution | Not read; the survey calls it the newest | Interesting for sandboxed tools (plan §12, P6). Least established. |
| **swarms-rs**, **Anda**, **langchain-rust** | Multi-agent coordination; subagents, skills and MCP; LangChain ports | Not read | Skip unless a spike finds a reason. |

One survey's own conclusion matches ours: expect to build the **durability layer** (checkpointing, crash recovery) yourself,
since no framework makes it the default. ADK-Rust's `adk-graph` claims to; that is the claim the spike must test.

**Decision (owner, 2026-12-13): build the harness in-house and use these crates as reference.** We read ADK-Rust, Swiftide and
AutoAgents for design (graph checkpoints, pause and resume, guardrails, eval shape, WASM tool sandboxing) and write our own
core. We still depend on **libraries** that are not agent frameworks: `rig-core`/`rig-agent` (providers), `sqlx`, pgvector,
`comrak`, `moka`, `tokio`, and `rmcp` (the official MCP SDK, phase 5). We do not take a framework dependency.

Why this is sound here: our state, budget gate, opt-in, ledger and audit must be our own Postgres tables and run before every
model call, and a framework's session store and server would sit beside them rather than replace them. The cost is writing the
durability layer ourselves, which the survey says every Rust project has to do anyway.

What the P0 spike does with these crates now: **read, not evaluate for adoption.** For each of the three, write down in
ADR-110 what design we take and what we reject, using the criteria below as the lens. A single drop-in piece (for example a
PII-redaction routine) may still be adopted if it passes all seven criteria and beats writing it; that is the exception, not the plan.

Criteria for any exception (all must hold):
1. State and logs live in **our Postgres tables**, not a parallel session store.
2. `ai_usage::admit` and the opt-in gate run **before every model call**, with a hook we control.
3. The loop can pause for a **browser tool call** and resume after a restart.
4. Deterministic replay from recorded steps works without calling the provider.
5. Dependency weight fits the 256 MB container and the build time; no feature we cannot turn off.
6. Releases are regular and the issue tracker shows real use, not a large crate count alone.
7. Licence is permissive.

**Revisit** if (a) we need a long-running code-execution agent, in which case it goes to the existing sandboxed runner
service (ADR-080, the only thing with the Docker socket), not into the API; or (b) a capability appears that has no Rust
equivalent and is worth a service. Neither is true today.

**Spike before committing (phase 0).** I have not verified that `rig-agent` 0.46 can pause a loop between tool calls
to wait for the browser, nor that it exposes Anthropic prompt-cache markers. If either is missing, the harness calls
`rig`'s completion API directly and runs the loop itself, which the design below does anyway. That is the fallback
and it is small.

## 4. Architecture

```mermaid
flowchart LR
  subgraph Browser
    ED[Editor session<br/>TipTap + WASM codec]
    CARD[Proposal cards<br/>ai-card / ai-ins / ai-del]
    RD[Reader Companion]
  end
  subgraph API["Rust API (one binary)"]
    RUN[Agent run<br/>state machine]
    REG[Tool registry<br/>read · propose · external]
    GATE[Budget + opt-in gate<br/>ai_usage::admit]
    VAL[Validators<br/>cover schema · SVG sanitizer · directive check]
    MCPS[MCP server - phase 4]
  end
  PG[(Postgres + pgvector<br/>agent_runs · agent_steps<br/>agent_proposals · agent_memories<br/>document_embeddings)]
  LLM[Model provider<br/>via rig]
  EXT[Web fetch / external MCP<br/>allowlisted]

  ED -- "POST run, NDJSON stream" --> RUN
  RUN -- "client tool call" --> ED
  ED -- "tool result" --> RUN
  RUN --> GATE --> LLM
  RUN --> REG --> VAL --> PG
  REG --> EXT
  RUN --> PG
  VAL -- "proposal" --> CARD
  CARD -- "owner accepts" --> ED
  RD -- "read-only run" --> RUN
  MCPS --> REG
```

### 4.1 Two agents, one harness

| | Reader helper | Writer helper |
|---|---|---|
| Who | Anyone, signed out | The owner, signed in |
| Where | Reader Companion panel | Editor AI tab (right panel), later ⌘K |
| Tools | Read only: this post, retrieval over **published** posts, glossary, series | Read, propose, external |
| Memory | None on the server (readers have no identity, ADR-081 is only proposed) | Owner-approved memories + style sheet |
| Gate | `AiFeature::Companion`, opt-in, per-IP limits (unchanged) | New `AiFeature::Agent`, owner switch, per-run caps |
| Writes | Never | Proposals only |

The reader helper is the Companion with more retrieval ("Not built: answers grounded in other posts" in COMPANION.md).
It stays a separate, read-only tool set so a public endpoint can never reach a propose tool. They share the loop,
the budget gate and the retrieval code, not the registry entries.

### 4.2 The run is a state machine

Parse, don't validate: a run is a typed enum persisted in `agent_runs`, steps are an append-only `agent_steps` log.

```
          ┌────────── cancel ──────────┐
queued → running ⇄ awaiting_client_tool → done
            │  ⇄ awaiting_owner        → failed
            └→ budget_stopped (resumable after the cap is raised) → cancelled
```

- `running`: the model is streaming or a server tool is executing.
- `awaiting_client_tool`: the model asked for something only the browser knows (the live draft, the selection, the
  rendered preview). The stream tells the editor, the editor answers with `POST /api/admin/agent/runs/{id}/tool_result`.
- `awaiting_owner`: a proposal needs a decision before the run continues (optional; most proposals do not block).
- A browser refresh resumes from the log. This is the one idea taken from LangGraph (durable, interruptible runs);
  we implement it with two tables, not the framework.
- Hard limits per run: max steps, max wall time, max tokens, max cents. `ai_usage::admit` runs **before every model
  call**, not once per run, so the monthly cap cannot be overshot by a long run.

### 4.3 Tool registry

Every tool declares its name, JSON schema, where it runs (server or editor) and an **effect class**:

| Class | Meaning | Examples | Needs the owner |
|---|---|---|---|
| **Read** | No effect | `get_draft`, `get_selection`, `get_outline`, `search_posts` and `list_recent_posts` (exist), `read_post`, `describe_ui`, `list_cover_catalogue`, `get_theme_tokens`, `load_skill` | no |
| **Propose** | Creates a proposal row; the page is untouched | `propose_edit`, `propose_metadata` (title, summary, tags, alt), `propose_cover`, `propose_block`, `propose_svg`, `propose_setting`, `propose_memory` | to accept |
| **External** | Reaches outside | `fetch_url` (hardened fetcher, ADR-094), `web_search`, allowlisted MCP tools | no, output is untrusted data |
| **Never** | No tool exists | publish, schedule, unpublish, delete, send newsletter, change auth or keys, deploy, anything on the host | n/a |

"Edit pages on my behalf" therefore means: the agent's proposal appears in the editor as the Editor board's AI card with
inserted and deleted spans (`.ai-card`, `.ai-ins`, `.ai-del`, Accept ⌘↵ / Discard are already on the board), and
Accept applies it through the normal editor transaction. That gives undo, autosave and revision history for free
(ADR-087) and makes the agent's reach exactly as large as the owner's next click.

A proposal stores `base` (the revision and a hash of the text it replaces). If the draft changed underneath it, the
card shows "out of date" instead of applying. Proposals also exist as rows (`agent_proposals`) so that a proposal made
through MCP from outside the editor (phase 4) waits in the owner's inbox.

### 4.4 UI knowledge without building from memory

The owner's rule is to follow the boards 1-1 and never build from memory, and it applies to the agent too. The agent gets
its picture of the UI from **generated files, not a hand-written prompt**:

- `ui-manifest.json`, built in CI by a script from `docs/redesign/*.dc.html` (board classes and structure), the
  directive list in `genuine-render`, `frontend/lib/cover/catalogue/*`, `_tokens.scss` (colour, type, spacing, motion
  tokens) and the editor's block schema (`lib/editor/blocks.ts`). CI fails if it is stale, the same ratchet idea as
  the parity baseline.
- `describe_ui(element)` returns one entry. The agent never gets the whole manifest in its prompt.
- Skills (§4.6) hold the *rules* (anneal's tokens, `k-*` kit, mono labels, motion must be time-based, keep the accent
  colour, no native controls). The manifest holds the *facts*.

### 4.5 Memory

| Tier | Holds | Store | Notes |
|---|---|---|---|
| Working | This run's transcript and tool results | `agent_steps` | Compacted by summary when long; tool results are truncated to a byte cap on write. |
| Site and article | The article, the rest of the site | The editor sends the draft; retrieval is `document_embeddings` (1024-d pgvector, exists) | Writer helper may read drafts; reader helper only published posts. |
| Durable | Owner's decisions and taste: "short intros", "never say 'delve'", "I rejected the blue cover for the Rust series" | `agent_memories` (text, scope: global / series / document, embedding, source run, `proposed` → `approved` / `rejected`) | The agent can only **propose** a memory (`propose_memory`); the owner approves it in the same card flow. Approved memories are retrieved by similarity and scope. |
| Style sheet | The 10 or so standing rules | One approved memory flagged `always`, capped at 2 KB | Always in the prompt, so it is the only place a rule is guaranteed to apply. |

Taken from Hermes: curated, bounded memory files plus search over past sessions. Not taken: the agent rewriting its own
memory or skills unreviewed. For a site with one author, a wrong silent memory is worse than a slightly repetitive
question. Past runs are searchable with the Postgres full-text search already in use (no new store).

### 4.6 Skills

Skills are Markdown files in the standard `SKILL.md` shape (name and description in front matter, then Overview,
When to use, Process, Red flags, Verification), kept in the repo (`backend/agent/skills/`) and embedded in the binary.
The prompt carries only each skill's name and one-line description. The agent calls `load_skill(name)` to get the body,
so the cost is paid only when a skill is used. Starting set:

1. `genuine-design-language`: tokens, kit, type, spacing, motion, accent colour; links to the generated manifest.
2. `cover-animations`: the 349-entry catalogue, how a spec is chosen (ADR-093), what a new motif must satisfy.
3. `svg-for-articles`: the allowed SVG subset, theme variables, size and motion rules, accessibility (title, desc).
4. `article-blocks`: every directive and when to use which (from `DOCUMENT-GRAMMAR.md` and the renderer).
5. `voice`: the existing `docs/VOICE.md`.
6. `editor-review`: a reviewer persona (clarity, structure, links to other posts, alt text, headings).
7. `design-critic`: checks a proposal against the board and the rules (contrast, overflow at 390 / 820 / 1440, reduced motion).

### 4.7 Generated assets: what can be generated safely

The repo already has one good rule (ADR-093): *nothing from the model reaches the page except a library id and an integer
seed.* The plan is to extend that rule, not to relax it, because `:::svg` today is an unsanitised passthrough of
**owner-authored** SVG (`compact_svg` in `crates/render/src/html.rs`) and the CSP is Report-Only with
`script-src 'unsafe-inline'`. Model output is not owner-authored. So:

| Asset | How it is made | What stands between it and the page |
|---|---|---|
| Cover / title-window animation | Pick or compose from the existing catalogue: motif id + seed (+ later, parameters from a typed schema) | `parseCover` accepts nothing else. Exists. |
| SVG diagram or illustration | The model writes SVG using theme variables | A **new allowlist sanitizer in `genuine-render`** (so the WASM editor and the API run the same code): fixed element and attribute lists, no `script`, `foreignObject`, event attributes, external `href`/`url()`, `style` limited to token variables, size and node caps, `title` and `desc` required. Malformed-input and XSS corpus tests are mandatory here. Output goes into a **distinct directive** from the passthrough one, so owner-authored SVG keeps working untouched. |
| Header image | An SVG or animated cover in the design language. Raster image models are out of scope unless the owner wants one (open question) | Same as above |
| Block from the catalogue (callout, tabs, timeline, diagram-sequence, accordion…) | Model writes directive Markdown | The WASM codec parses it before the card is shown; a parse error goes back to the model, not the owner |
| Interactive element, safe tier | Fill in the existing interactive directives (tabs, accordion, diagram steps, runnable code) | Same codec check |
| Interactive element, free-form tier (phase 5) | The model writes HTML, CSS and JS for a one-off widget | Rendered **only** in a sandboxed iframe: `sandbox="allow-scripts"` without `allow-same-origin`, on a page of its own with its own restrictive CSP (not `srcdoc`, which inherits the post's; ADR 2026-12-23-toys-in-a-sealed-frame), theme tokens in by `postMessage`, owner reviews source before accepting, size cap. It never runs in the page origin. |
| New cover motif or new UI component code | The agent writes a TS module or SCSS | **A pull request against the repo**, reviewed and run through the parity harness, never applied at runtime |

### 4.8 UI/UX edits in the reader and editor

Updated 2026-12-13 after the owner asked that the agent **drive the UI and make any edit a user can**, with animations.
That is now a first-class part of the design: a **UI action layer** (one registry the buttons, shortcuts, ⌘K and the agent all
use), action **tiers** (view, draft edit, preference, publish-class), an optional **auto-apply** mode for drafts with a
snapshot and Undo run, and an **agent-driven motion** layer. See [AGENT-ARCHITECTURE.md §10 and §11](AGENT-ARCHITECTURE.md) and
[AGENT-PLAN.md §31 and §32](AGENT-PLAN.md). The explorer and code-project actions from the multi-file design and the
references editor are included.

What remains out: changing the app's **code** live. New UI is a spec plus an agent-drafted pull request, as before.
Where "any edit a user can do" meets the safety rules (publish-class actions, published posts, auto-apply, site-wide
appearance, moderation, self-modification) the owner must decide; the list is in AGENT-ARCHITECTURE.md §10.

### 4.9 Web MCP

"Web MCP" can mean three things; we handle them separately and none blocks the others.

1. **Our tools as an MCP server** (`rmcp`, Streamable HTTP, bearer token scoped to read and propose). This lets the owner
   drive the same registry from Claude Desktop or Claude Code, with proposals landing in the editor inbox. Phase 4.
2. **MCP servers we consume** (research, for example Firecrawl's MCP server). Allowlist in Settings, each server with its own on/off,
   tool results treated as untrusted data. `rig` has an `rmcp` feature with a `McpTool` bridge. Phase 4, optional.
3. **WebMCP** (`navigator.modelContext.registerTool`, the W3C Web Machine Learning CG draft). It is a Community Group draft
   (latest April 2026), shipped in Chrome 146 behind a flag, and per the sources I read no major agent calls it yet. We
   register our editor tools through a ten-line shim when the API exists, so a browser agent can use them later.
   We do not depend on it. Note that our own agent does not need it: it already reaches the editor through the stream.

### 4.10 Cost controls

- Monthly cap stays the hard stop; `admit` before every model call; a run that hits the cap becomes `budget_stopped`, not an error.
- Per-run caps (steps, wall time, tokens, cents) and a per-day writer cap, all in Settings → AI beside the existing ones.
- Prompt caching on the static prefix (system prompt, tool schemas, style sheet); skills load on demand so they do not
  inflate every call. Whether `rig` passes cache markers is a phase 0 check.
- Model tiers by step: a small model for alt text, tags, routing and summaries; the main model for the loop; the largest only when the owner presses "Design" on an asset. The tier names are settings, not code.
- Tool results are truncated, retrieval `k` is small, long runs are summarised.
- The UI shows the run's cost live, and Settings → AI → Usage lists agent calls under their own feature (existing `CallKind`).

### 4.11 Safety checklist

1. Owner-only for the writer helper (JWT); the public helper has no propose tool in its registry at all.
2. Effects are proposals; applying is a click in the editor, undoable, and writes a revision.
3. Dangerous actions have no tool. They are not "behind approval", they are absent.
4. Everything model-made passes a schema, the codec, or the sanitizer before a card is drawn.
5. Prompt injection: web pages, comments and guestbook notes are wrapped as untrusted data, and cannot create effects because
   effects need a click. Each proposal shows its provenance ("from web page").
6. Runs and accepted proposals are written to the audit log (ADR-090). Per-IP and per-user rate limits.
7. A switch in Settings → AI turns the agent off instantly (the existing `AiFeatures` gate).

## 5. Testing, as CLAUDE.md asks (risk, not volume)

- Run state machine: legal and illegal transitions, resume after refresh, `budget_stopped` then resume.
- Budget gate: a long run stops at the cap and never overshoots; `admit` is called per model call.
- Proposal staleness: applying against a changed draft is refused.
- SVG sanitizer: a corpus of malformed and hostile inputs, run natively and in WASM, same results.
- Registry: the public registry contains no propose tool (a test that enumerates it).
- A small **evaluation set** of recorded owner tasks (rewrite this intro, pick a cover for this post, make this diagram)
  scored by rubric, so a prompt or model change can be compared. A handful, not hundreds.
- Frontend: Vitest for the proposal reducer and card state; board parity for the cards through `just parity`.

## 6. The listed projects

Facts are from each repo's README snapshot (Oct to Dec 2026); I could not read commit dates or release lists from those
pages, so "maintained" below means "large, recently changing README", not a verified release cadence.

| Project | What it is | Licence | Verdict | Why |
|---|---|---|---|---|
| [hermes-agent](https://github.com/NousResearch/hermes-agent) | Self-improving personal agent: CLI and chat gateway, bounded memory files, FTS session search, skills (agentskills.io), MCP, six terminal backends | MIT | **Ideas only** | Python, built to run as the owner's own agent with a shell. No documented embed API. Take: bounded curated memory, session recall, skills as files. Skip: autonomous skill and memory rewriting, terminal backends. |
| [firecrawl](https://github.com/firecrawl/firecrawl) | Web search, scrape, crawl, map API; MCP server | AGPL-3.0 core, MIT SDKs | **Optional later, via MCP** | Self-hosting needs Redis, Postgres and a browser service on a VM that is already shared with anneal; Cloud-only features are missing from self-host. Use the hosted API or its MCP server only if the owner wants live research. Default research is the hardened fetcher plus provider search. AGPL is fine for calling an unmodified service over HTTP, but do not fork it into the API. |
| [AutoGPT](https://github.com/Significant-Gravitas/AutoGPT) | Hosted "team of AI experts" platform, workflow builder | Polyform Shield (platform), MIT (classic) | **Skip** | A product, not a library; Polyform Shield is not open source. |
| [agency-agents](https://github.com/msitarzewski/agency-agents) | A large set of persona prompts as Markdown, installed into coding tools | MIT | **Ideas only** | They are coding-tool personas. Read two or three (editor, design review, accessibility) when writing our own `editor-review` and `design-critic` skills; do not import the roster. |
| [dify](https://github.com/langgenius/dify) | LLM app platform: workflows, RAG, agents; own API, web UI, Docker stack (≥4 GB RAM) | "Dify Open Source License" (Apache 2.0 plus extra conditions I could not read) | **Skip** | A second product with its own database, auth and UI. Contradicts the modular monolith and the shared VM. |
| [langflow](https://github.com/langflow-ai/langflow) | Visual flow builder; flows served as APIs or MCP servers | MIT | **Skip** | Same objection as Dify. It has also had a serious unauthenticated remote-code-execution advisory in 2025 (CVE-2025-3248, from my own knowledge; check before citing). |
| [langchain](https://github.com/langchain-ai/langchain) | Agent framework, Python (JS separate) | MIT | **Skip** | Ruled out in ADR-025/026; no Rust SDK on the README. `rig` is the Rust equivalent we already use. |
| [langgraph](https://github.com/langchain-ai/langgraph) | Durable, stateful agent orchestration with human-in-the-loop | MIT | **Ideas only** | Python or JS. Take: durable runs, interrupt and resume, state you can inspect. We build it as §4.2 with two tables. |
| [awesome-llm-apps](https://github.com/Shubhamsaboo/awesome-llm-apps) | A collection of example agents and RAG apps | Apache-2.0 | **Reading list** | Examples, not a dependency. Browse for memory and generative-UI patterns when a phase starts. |
| [pi](https://github.com/earendil-works/pi) | Minimal TypeScript agent harness: core loop, extensions, skills, RPC and JSON modes | MIT | **Ideas only** | Closest in spirit to the harness we want (small core, skills, extensions). It is Node, and its README says it has no built-in permission system, which is the part we need most. |
| [agent-skills](https://github.com/addyosmani/agent-skills) | 26 engineering `SKILL.md` workflows (spec, TDD, review, ship) | MIT | **Adopt for our dev workflow, copy the format** | Not a runtime dependency. Our `SKILL.md` shape (Red flags, Verification) is borrowed from it. Optionally install a few for the Claude Code threads that build this repo. |
| [taste-skill](https://github.com/Leonxlnx/taste-skill) | A skill for building polished marketing sites | MIT | **Ideas only** | Its design opinions would compete with anneal, which the owner has ruled out as an influence. Take only the finish gate: render at several widths, check, at most three fix rounds. |
| [Agent-Reach](https://github.com/Panniantong/Agent-Reach) | Python CLI giving agents read access to X, Reddit, YouTube, LinkedIn and others, using cookies copied from the owner's Chrome | MIT | **Skip** | Needs the owner's logged-in browser cookies and scrapes sites whose terms may forbid it; several platforms are marked experimental. Poor fit for a writing assistant, and a bad risk. |

**Dependencies we would actually add:** `rmcp` (official Rust MCP SDK, client and server, Streamable HTTP, OAuth) in phase 4.
I could not confirm its licence from the page I read; check it before adding. Nothing else.

## 7. Phased plan

The detailed plan and checklists are in [AGENT-PLAN.md](AGENT-PLAN.md). Phases, each behind `AiFeature::Agent` and useful alone:

| Phase | Delivers |
|---|---|
| **P0 Spike** | Measure latency and cost; answer the `rig-agent`, pgvector and cache questions; confirm `rmcp` licence. |
| **P1 Harness core** | Run state machine, tools, policy and stop rules, persistence, recorder, replay and first evals, stream, proposals and undo in the editor, performance gates. |
| **P2 Context, memory, RAG** | Compaction and offloading, owner-approved memory, hybrid retrieval, better reader helper. |
| **P3 Design language and assets** | UI manifest, skills, SVG sanitizer, cover, block, SVG and settings proposals, deterministic verifier. |
| **P4 Many agents** | Roles and routing, sub-agents, LLM verifier, parallel candidates, caches, fork and live evals. |
| **P5 Outside world** | MCP server and client, web research, wakeups and inbox, credential broker, tool discovery. |
| **P6 Optional, own ADR each** | Sandboxed widgets, runner jobs, sandboxed code tools, agent-opened PRs. |

What is deliberately not planned, and why, is in [AGENT-PLAN.md §28](AGENT-PLAN.md).

## 8. Open questions for the owner

1. **Runtime:** Rust only (recommended), a Python sidecar, or PyO3? (§3)
2. **"UI/UX edits":** answered in part: the agent drives the UI through actions (§4.8). Still open: changing the app's own code live. I advise against it (no undo); agent-drafted PRs instead.
3. **Interactive elements:** start with the existing interactive blocks only (recommended), or also free-form widgets in a sandboxed frame in phase 5?
4. **Header images:** are animated SVG and catalogue covers in the anneal style enough, or do you want raster images from an image model (a second provider, a second bill, and a look that will not match the design language)?
5. **Research on the web:** hardened fetch plus provider search (recommended), or hosted Firecrawl through MCP?
6. **Reader helper memory:** none on the server (recommended until reader identity, ADR-081, is decided), or per-reader memory later?
7. **Writer helper default:** on for you as soon as it ships, with its own monthly share of the cap? Which model tier should be the main one?
8. **Runner for screenshots (phase 5):** may the sandboxed runner service also host a headless browser?

9. **Publish-class actions** (publish, schedule, unpublish, delete, send, deploy, backups, moderation): **decided 2026-12-13: prepare only**, the owner presses the final button. (AGENT-ARCHITECTURE.md §10)
10. **Auto-apply mode** for drafts, with a snapshot and Undo run, off by default: yes?
11. **Published posts:** agent edits staged as proposals and published only by your own Save (recommended)?
12. **Site-wide appearance and Home or Featured order:** proposal only (recommended)?

### Decisions taken on 2026-12-17

The owner answered "Do recommended approaches" to the list of open points, so the **recommended option of each open question is adopted**.
If any of these was not meant, say so and it is reversed here and in the plan.

| Q | Adopted |
|---|---|
| 1 | Rust only (already decided) |
| 2 | No live code changes; agent-drafted pull requests for new primitives (plan §43) |
| 3 | Existing interactive blocks first; sandboxed widgets only in phase 6 with their own ADR (built 2026-12-23 as `:::toy`) |
| 4 | Animated SVG and the catalogue covers; no raster image model |
| 5 | Hardened fetch plus provider search; no hosted Firecrawl for now |
| 6 | No server memory for the reader helper |
| 7 | Writer helper on for the owner when it ships, with its own share of the monthly cap; main model tier **balanced**, small model for cheap helpers |
| 8 | The runner side may host a headless-browser **preview service** in phase 6 (separate service, no Docker socket on the API) |
| 10 | Auto-apply for drafts: yes, off by default, with snapshot and Undo run |
| 11 | Published posts: an accepted edit goes into the post's pending changes, its **working copy** (plan §39), and is published only by the owner |
| 12 | Site-wide appearance and Home or Featured order: proposal only |
| extra | `:::steps` becomes a **new directive** (a procedure with a body per step), added with a board section first; fallback text is stored as `desc` on the directive; the first phase to start is **P0** |

## 9. Sources read for this document

README snapshots of the thirteen repositories linked in §6; the Claude Agent SDK overview
(code.claude.com/docs/en/agent-sdk/overview); docs.rs pages for `rmcp` 3.12 and `rig-core`'s `McpTool`; the W3C WebMCP
draft and a May 2026 status write-up; this repo's ADR-025, -026, -080, -086, -087, -090, -093, -094 and -107,
`docs/COMPANION.md`, `docs/DOCUMENT-GRAMMAR.md` and `backend/src/api/ai/`, `backend/src/infra/ai/`.
