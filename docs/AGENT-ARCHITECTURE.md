# Agent architecture: how it fits together

The design the assistant was built from. Most of it runs on the site today; [AGENT-CONTRACTS.md](AGENT-CONTRACTS.md) lists what exists, and the
ticks in the plan say what does not. Read with [AGENT-COMPANION.md](AGENT-COMPANION.md) (decision) and
[AGENT-PLAN.md](AGENT-PLAN.md) (build plan and checklists). This file shows where each part sits and how a request moves
through them. Decisions behind it: ADR-110. Owner decision 2026-12-13: the harness is written in-house in Rust.

"Graph" appears twice in this design, and both are used:

1. **The site's own corpus graph** that already exists (`domain/graph.rs`, `infra/graph.rs`, the `/graph` page): documents as nodes,
   `[[wikilinks]]` (`document_links`), shared tags and series as edges. The agent uses it to expand retrieval and suggest links.
2. **The run graph**: the agent's own states and transitions (§4), which is what makes checkpoints, branching and replay work.

## 1. The whole thing in one picture

```mermaid
flowchart TB
  subgraph Browser["Browser (owner or reader)"]
    direction TB
    EDITOR["Editor workspace<br/>TipTap + WASM codec"]
    CARDS["Proposal cards, run list,<br/>trace view, memory approvals"]
    READER["Reader Companion panel"]
    TOOLX["Editor tool executors<br/>get_draft, get_selection, apply"]
    WMCP["WebMCP shim<br/>behind a flag, later"]
  end

  subgraph API["Rust API, one binary"]
    direction TB
    HTTP["api/agent<br/>runs stream, tool_result,<br/>proposals, memories, traces"]
    subgraph CORE["agent-core, agent-spec: pure domain, no IO"]
      REDUCER["Run reducer<br/>state machine"]
      POLICY["Policy and stop rules"]
      DETECT["Loop and stagnation<br/>detectors"]
      CTX["Context assembler<br/>and compaction"]
      HANDLES["Typed handles"]
    end
    subgraph DRIVER["agent-runtime and adapters: the shell that does IO"]
      DRV["Driver<br/>executes effects"]
      HOOKS["Hooks: scrub, validate,<br/>truncate, audit"]
      REG["Tool registry"]
      VERIF["Verifiers<br/>deterministic, then LLM"]
      MEM["Memory service"]
      CACHE["Exact and semantic cache"]
      BROKER["Credential broker"]
    end
    MODELPORT["ModelPort<br/>over rig-core and rig-agent"]
    MCPS["MCP server, rmcp<br/>phase 5"]
    MCPC["MCP client, allowlisted<br/>phase 5"]
    WORKERS["Workers<br/>events, retention, curator"]
    GATE["ai_usage::admit<br/>opt-in and budget"]
  end

  subgraph DATA["Postgres + pgvector"]
    RUNS[("agent_runs, agent_steps,<br/>agent_artifacts, agent_ledger")]
    PROPS[("agent_proposals,<br/>agent_memories, agent_cache")]
    SITE[("documents, revisions,<br/>document_links, document_embeddings,<br/>ai_usage, audit_events")]
  end

  subgraph OUT["Outside"]
    LLM["Model providers<br/>Anthropic, OpenAI, compatible"]
    EMB["Embedding provider<br/>Voyage or OpenAI"]
    WEB["Web via hardened fetcher"]
    EXTMCP["External MCP servers"]
    RUNNER["Runner service<br/>owns the Docker socket"]
  end

  EDITOR --> HTTP
  READER --> HTTP
  HTTP --> DRV
  DRV <--> REDUCER
  REDUCER --> POLICY
  REDUCER --> DETECT
  DRV --> CTX
  CTX --> HANDLES
  DRV --> GATE
  GATE --> MODELPORT
  MODELPORT --> LLM
  DRV --> HOOKS
  HOOKS --> REG
  REG --> VERIF
  REG --> MEM
  REG --> CACHE
  REG --> BROKER
  REG --> EMB
  REG --> WEB
  MCPC --> EXTMCP
  REG --> MCPC
  MCPS --> REG
  WMCP -.-> TOOLX
  DRV --> RUNS
  MEM --> PROPS
  REG --> SITE
  WORKERS --> DRV
  WORKERS --> RUNS
  HTTP -- "NDJSON stream" --> CARDS
  HTTP -- "client tool call" --> TOOLX
  TOOLX -- "tool result" --> HTTP
  CARDS -- "accept or discard" --> HTTP
  REG -. "later, P6" .-> RUNNER
```

**Reading it.** Everything inside the API is one binary. The **pure domain** (`agent-core`, `agent-spec`; crate map in §13) decides what happens next and
never does IO; the **driver** does the IO it asks for. The only things that leave the API are the model, embeddings, the
hardened fetcher, allowlisted MCP servers, and (phase 6) the runner service. The API never gets the Docker socket.

## 2. Where each part lives

| Concern | Where | Built on |
|---|---|---|
| Run state machine, policy, stop rules, stagnation, context budgeting, handle types | `backend/crates/agent-core` (reusable crate, no `sqlx`, `axum`, `rig` or `tokio`) | `serde`, `thiserror`, `blake3` |
| Driver, hooks, registry, verifiers, caches, broker, workers, scheduler | `backend/crates/agent-runtime`; genuine.dev wiring and domain packs in `backend/src/infra/agent/` | `tokio`, `rayon`, `moka`, `arc-swap` |
| Model access | `ModelPort` adapter, crate `agent-model-rig` | `rig-core`, `rig-agent` (already in the tree) |
| HTTP: stream, tool results, proposals, memories, traces | `backend/src/api/agent/` | `axum`, existing `AuthUser` |
| RAG | `infra/embeddings_repo.rs`, `infra/ai/embeddings.rs`, new `infra/agent/tools/retrieval.rs` | pgvector, `rig-postgres`, existing chunker |
| Corpus graph | `domain/graph.rs`, `infra/graph.rs` (exist), new `graph_neighbours` tool | `document_links` table |
| Web MCP | crate `agent-mcp` (server and client; MCP servers mount as packs) | `rmcp`, phase 5 |
| Memory | crate `agent-memory-pgvector`, table `agent_memories` | pgvector, Postgres full-text |
| Workers | `agent-runtime` workers, started beside the existing ones in `server.rs` | `tokio`, `CancellationToken` |
| Editor side | `frontend/lib/agent/` (stream decoder, run reducer, tool executors, proposal state) and `frontend/components/editor/agent/` | existing editor session |
| Skills and UI manifest | `backend/agent/skills/*.md`, generated `ui-manifest.json`, embedded in the binary | `include_str!` |

The dependency rule from CLAUDE.md holds at crate level: domain crates import nothing from infrastructure or from the host, and a CI script reads `cargo metadata` to forbid it (§13).

## 3. One request, end to end

The owner selects a paragraph in the editor and asks: "tighten this and suggest a cover".

```mermaid
sequenceDiagram
  autonumber
  participant Ed as Editor (browser)
  participant Api as api/agent
  participant Drv as Driver
  participant Core as Core reducer
  participant Gate as admit (budget, opt-in)
  participant Llm as Model via rig
  participant Reg as Tool registry
  participant Pg as Postgres + pgvector

  Ed->>Api: POST run (task, selection, draft snapshot)
  Api->>Drv: start run
  Drv->>Pg: insert run, store draft snapshot as artifact
  Drv->>Core: event: owner message
  Core-->>Drv: effect: call model
  Drv->>Drv: assemble context (prefix, pinned, memories, history)
  Drv->>Gate: admit(Agent)
  Gate-->>Drv: ok or BudgetStopped
  Drv->>Llm: request (cached prefix first)
  Llm-->>Drv: stream chunks
  Drv-->>Ed: NDJSON text and tool-call chunks (no buffering)
  Note over Ed: partial propose_edit arguments<br/>already render as ai-ins and ai-del
  Llm-->>Drv: tool call: search_posts
  Drv->>Core: event: tool call
  Core-->>Drv: effect: run tool (policy allowed)
  Drv->>Reg: search_posts (ledger key, deadline)
  Reg->>Pg: embed query (cached), vector + text + graph neighbours, fuse
  Pg-->>Reg: passages with heading anchors
  Reg-->>Drv: result (over cap becomes artifact handle)
  Drv->>Llm: next turn with tool result
  Llm-->>Drv: tool call: get_selection (runs in the editor)
  Drv-->>Ed: client tool call
  Ed->>Api: POST tool_result
  Api->>Drv: event: tool result
  Llm-->>Drv: tool calls: propose_edit, propose_cover
  Drv->>Reg: validate (codec parse, cover schema, edit base hash), then review what the change adds to the whole document
  Reg->>Pg: ledger intent, insert proposals, ledger done
  Drv->>Reg: verifier run in a fresh context
  Reg-->>Drv: findings (none, or repair round)
  Drv-->>Ed: proposal cards (verified)
  Ed->>Api: accept proposal 1
  Api->>Pg: mark accepted, record revision
  Ed->>Ed: apply as one editor transaction (undoable)
  Core-->>Drv: effect: finish, write summary, propose memory
  Drv->>Pg: step log, usage, audit event
```

Points that carry the design:
- **Budget is checked at step 7 before every model call**, not once per run.
- **Chunks reach the browser at steps 10 and 11 as they arrive**; persistence is write-behind and never blocks the stream.
- **A client tool** (steps 20 to 23) pauses the run in `AwaitingClientTool`; a refresh or restart resumes from the log.
- **Nothing changes the draft** until the owner's click (step 30) is applied in the editor (step 32). Steps 25 and 26 only create rows.
- **Retry safety**: step 26 goes through the ledger, so a retried step cannot create two proposals.

## 4. The run as a graph (state machine)

```mermaid
stateDiagram-v2
  [*] --> Queued
  Queued --> Running: start
  Running --> AwaitingClientTool: editor tool call
  AwaitingClientTool --> Running: tool result
  Running --> AwaitingOwner: proposal needs a decision
  AwaitingOwner --> Running: accept or discard
  Running --> BudgetStopped: cap reached
  BudgetStopped --> Running: budget again, asked every 20 s
  Running --> Stagnated: loop detector, second hit
  Running --> Failed: fatal error
  Running --> Done: model finished, verified
  Running --> Cancelled: owner cancel
  AwaitingClientTool --> Cancelled: owner cancel
  AwaitingOwner --> Cancelled: owner cancel
  Done --> [*]
  Failed --> [*]
  Cancelled --> [*]
  Stagnated --> [*]
```

State is a fold of the append-only `agent_steps`. Every step number is a checkpoint, so **branch from here** copies the log up
to that step and continues as a new run. Replay swaps `ModelPort` for a recorded one and re-uses recorded tool results
without repeating effects.

## 5. Retrieval: RAG plus the corpus graph

```mermaid
flowchart LR
  Q["Question or draft passage"] --> EMBQ["Query embedding<br/>LRU cache, started early"]
  Q --> FTS["Full-text and trigram search<br/>existing, ADR-105"]
  EMBQ --> VEC["pgvector search<br/>scope filter in the query"]
  VEC --> FUSE["Reciprocal-rank fusion"]
  FTS --> FUSE
  FUSE --> TOP["Top passages"]
  TOP --> EXPAND["Corpus graph expansion<br/>wikilinks, series, shared tags"]
  EXPAND --> SCOPE["Scope check<br/>readers: published only"]
  SCOPE --> CITE["Passages with heading anchors<br/>and why-included label"]
  MEMQ["Approved memories"] --> VEC
  CATQ["Cover catalogue and UI manifest<br/>embedded the same way"] --> VEC
  CITE --> MODEL["Model sees passages, not documents"]
```

- Retrieval is a **tool the agent chooses to call**, so a run only pays for it when needed.
- **Built (2026-12-22):** words and vectors at once, fusion, the scope in every query, passages with heading anchors
  (`infra::retrieval`, the tools `site.passages` and `docs.passages`). The vector search is exact, not through the index
  (ADR 2026-12-22-hybrid-retrieval-exact-scan). **Not built:** the query-embedding cache and early embed, graph expansion,
  the why-included label, and the catalogue and manifest corpora.
- The graph step is cheap and uses data we already store: from the top passages it adds linked and series neighbours, which
  helps "what should this post link to" and "what did I already say about X".
- The same store and the same query path serve memories, the cover catalogue and UI facts, so there is one retrieval
  implementation to test and benchmark.

## 6. Workers

The API already starts background tasks beside the server in `server.rs` (re-render, scheduled publish, GitHub publisher,
content backup, restore drill, outbox, health). The agent adds a few in the same style: a `tokio` task with a
`CancellationToken`, claiming rows with `FOR UPDATE SKIP LOCKED`, at-least-once delivery made safe by the ledger.

```mermaid
flowchart LR
  subgraph Triggers
    T1["Owner accept or reject"]
    T2["Editor tool result"]
    T3["Timer"]
    T4["Content event:<br/>post published, comment arrived,<br/>draft idle a day"]
  end
  T1 --> EV[("agent_events")]
  T2 --> EV
  T3 --> EV
  T4 --> EV
  EV --> W1["Run worker<br/>claims event, resumes run"]
  W1 --> DRV["Driver"]
  DRV --> INBOX[("agent_proposals<br/>inbox, never auto-applied")]
  W2["Retention worker<br/>prunes old steps and artifacts"] --> RUNS[("agent_runs, agent_steps")]
  W3["Memory curator<br/>small model proposes memories<br/>from finished runs"] --> MEMS[("agent_memories: proposed")]
  W4["Re-embed worker<br/>exists, ADR-026"] --> EMBS[("document_embeddings")]
  GATE["Background cap, separate<br/>from interactive cap"] -.-> W1
  GATE -.-> W3
```

Background runs need their own switch per trigger and a smaller budget, and they only ever produce **proposals in an inbox**.
Interactive runs do not need workers except to resume after a restart.

## 7. Web MCP: three directions

```mermaid
flowchart LR
  subgraph In["Our tools exposed"]
    CD["Owner's Claude Desktop or Claude Code"]
    BA["Browser agent via WebMCP, later"]
  end
  subgraph Us["genuine.dev API"]
    MS["MCP server, rmcp<br/>scoped token: read and propose only"]
    REG["Tool registry"]
    MC["MCP client<br/>allowlist in Settings"]
    FETCH["Hardened fetcher"]
  end
  subgraph Out["Tools consumed"]
    FC["Research MCP, for example Firecrawl, optional"]
    OTHER["Other allowlisted servers"]
    WEBP["Web pages"]
  end
  CD -->|"Streamable HTTP, bearer"| MS
  BA -.->|"navigator.modelContext"| Ed["Editor tools"]
  MS --> REG
  REG --> MC
  MC --> FC
  MC --> OTHER
  REG --> FETCH
  FETCH --> WEBP
  MS -->|"proposals land in the editor inbox"| INBOX[("agent_proposals")]
```

- Whatever comes in or goes out passes the **same registry, policy and ledger**; MCP is just another door.
- Tokens for our server are hashed, scoped, expiring and revocable. Outbound server credentials sit behind the broker.
- Text coming back from the web or from external MCP servers is **untrusted data**: it cannot cause an effect, because effects
  need an owner click, and any proposal made after reading it is labelled with that provenance.

## 8. Data model

New tables (all additive migrations) beside the ones that exist:

```mermaid
erDiagram
  documents ||--o{ document_embeddings : "chunks"
  documents ||--o{ document_links : "wikilinks"
  documents ||--o{ revisions : "history"
  documents ||--o{ agent_runs : "context"
  agent_runs ||--o{ agent_steps : "append-only log"
  agent_runs ||--o{ agent_artifacts : "offloaded values"
  agent_runs ||--o{ agent_run_skills : "skill versions loaded"
  agent_runs ||--o{ agent_proposals : "creates"
  agent_runs ||--o{ agent_ledger : "effects"
  agent_runs ||--o| agent_runs : "parent or branched from"
  agent_proposals }o--o| revisions : "applied as"
  agent_memories }o--o| agent_runs : "proposed by"
  agent_cache }o--|| documents : "keyed by revision"
  agent_runs ||--o{ ai_usage : "spend per call"
  agent_runs ||--o{ audit_events : "start, stop, accept"

  agent_runs {
    uuid id
    text role
    text state
    text stop_reason
    int budget_cents
    int spent_cents
    uuid parent_run
    uuid branched_from_run
    int branched_from_seq
  }
  agent_steps {
    uuid run_id
    int seq
    text kind
    jsonb payload
    int tokens_in
    int tokens_out
    int cache_read_tokens
    int latency_ms
  }
  agent_artifacts {
    uuid handle
    uuid run_id
    text kind
    bytea content
    text content_hash
  }
  agent_imported_skills {
    text name
    text text
    text version
    bool on_for_owner
  }
  agent_run_frames {
    bigint id
    uuid run_id
    timestamptz at
    text kind
    jsonb frame
  }
  agent_run_skills {
    uuid run_id
    text skill
    text version
    timestamptz first_loaded_at
  }
  agent_proposals {
    uuid id
    uuid run_id
    text kind
    jsonb payload
    text base_hash
    text state
    uuid applied_revision
  }
  agent_memories {
    uuid id
    text scope
    text body
    vector embedding
    text state
    bool always
  }
  agent_ledger {
    text idempotency_key
    text effect_kind
    text state
    text result_ref
  }
  agent_cache {
    text key_hash
    uuid document_id
    text revision
    text prompt_version
    timestamptz expires_at
  }
  agent_events {
    uuid id
    uuid run_id
    text kind
    timestamptz wake_at
    text claimed_by
  }
```

`agent_events` links to a run by `run_id` and is drawn separately in §6. Field lists are indicative; exact columns are fixed in the P1 migration.

## 9. Trust boundaries and secrets

```mermaid
flowchart LR
  subgraph Untrusted["Untrusted: treat as data"]
    MODEL["Model output"]
    WEBTXT["Fetched pages and MCP results"]
    READERTXT["Comments, guestbook, reader questions"]
  end
  subgraph Gate["Checks that always run, in code"]
    V1["Argument types, deny unknown fields"]
    V2["Policy: default deny, per-role allowlist"]
    V3["Sanitizers and codec parse"]
    V4["Scrubber: secrets out of prompts, traces, logs"]
  end
  subgraph Trusted["Trusted"]
    TOOLS["Registered tools"]
    BROKER["Credential broker<br/>secrets never leave it"]
    OWNER["Owner's click in the editor"]
    DB[("Postgres")]
  end
  MODEL --> V1 --> V2 --> TOOLS
  WEBTXT --> V3
  READERTXT --> V3
  V3 --> TOOLS
  TOOLS --> BROKER
  TOOLS --> V4 --> DB
  TOOLS -->|"proposal, never a write"| OWNER
  OWNER -->|"undoable transaction, new revision"| DB
```

The model, the web and readers are on the left, and there is no arrow from them to the database or to a secret. Every path to a
change goes through a registered tool, the checks, and finally the owner.

## 10. The UI action layer: the agent drives the UI

**What is there today.** The editor's actions are spread over a 600-line session hook (`useEditorSession.ts`), window events
(`editor-command`, `editor-insert`), the ⌘K palette, keyboard shortcuts and click handlers in each component. There is no single
list of "what a user can do", so an agent would have to click through the page (fragile, slow, and unsafe) or each feature would
need its own hand-made tool. The root fix, not a workaround, is an **action registry** that the UI itself uses.

```mermaid
flowchart LR
  subgraph Callers["Everything that can trigger an action"]
    BTN["Buttons and menus"]
    KEY["Keyboard shortcuts"]
    PAL["⌘K palette"]
    AGT["Agent: ui tools"]
    WM["WebMCP shim, later"]
  end
  subgraph Layer["frontend/lib/actions"]
    DISP["dispatchAction(id, input)"]
    REGA["Action registry<br/>id, schema, tier, enabled, run, undo"]
    GATE["Tier gate<br/>view, draft, preference, publish-class"]
    SNAP["ui.snapshot<br/>panels, tabs, selection,<br/>block tree, explorer, enabled actions"]
  end
  subgraph Targets["What actions act on"]
    SESS["EditorSession and ProseMirror"]
    EXPL["Explorer and code project"]
    REFS["References editor"]
    READ["Reader controls"]
    SETT["Presets and comfort settings"]
  end
  PRES["Presence layer<br/>banner, target ring, cursor, motion"]
  BTN --> DISP
  KEY --> DISP
  PAL --> DISP
  AGT --> DISP
  WM -.-> DISP
  DISP --> GATE
  GATE --> REGA
  REGA --> SESS
  REGA --> EXPL
  REGA --> REFS
  REGA --> READ
  REGA --> SETT
  REGA -. "agent-driven only" .-> PRES
  SESS --> SNAP
  EXPL --> SNAP
  READ --> SNAP
  SNAP -- "state the model sees" --> AGT
  REGA -- "JSON Schema export at build" --> BE["Backend registers ui.* tools<br/>as editor-side tools"]
```

- **One path for owner and agent.** A button calls `dispatchAction("editor.insertBlock", {...})`, and so does the agent. The
  handler, its checks and its animation are the same, so the agent cannot do anything the UI cannot, and the UI cannot drift
  from the agent's tools.
- **The agent's UI tools are generated from the registry** (schema exported at build, like the wire types), so a new feature is
  agent-drivable the day it registers its actions. That includes the file explorer and code-project actions from
  `docs/redesign/CODEBASE.md` (new file or folder, rename and move with step paths rewritten, set entry, add step from
  selection, import), and the references editor.
- **The agent sees structure, not pixels.** `ui.snapshot` returns open panels, active tab and file, the selection, the block tree
  with ids, the explorer tree, form values and which actions are enabled right now. It is compact, cheap and exact. Screenshots
  are an optional later check (plan §16, phase 6).
- **A CI check keeps it complete**: a lint fails when an interactive control in the editor or reader has a handler that is not an
  action, and a unit test checks every action has a schema, a tier and an `enabled` rule. New features register their actions as
  part of being done (to be added to the PR checklist).
- Migration is per surface: the editor core first, then explorer and code project, references, reader controls, presets.

### Action tiers

Every action has one tier. The tier decides what the agent may do with it, and the policy in `agent-core` enforces it.

| Tier | What | Examples | Agent may |
|---|---|---|---|
| **T0 View** | Reversible, nothing saved | Open a panel, tab or file; scroll to a heading; select; switch preview width; expand a folder; in the reader, jump to a section or highlight | Do it live, with the presence layer showing |
| **T1 Draft edit** | Changes a draft's content, undoable | Type or replace text, insert, move or delete blocks, format, project file operations, add a reference, set a cover, fill metadata, add an image | Propose; or do it live in **auto-apply mode** (owner switch per run, drafts only, see below) |
| **T2 Preference** | How things look or lay out | This device: theme, accent, comfort settings, panel layout. Site-wide: theme family, per-page overrides, Home and Featured order | Device-local: do it with an undo toast. Site-wide: propose only |
| **T3 Publish-class** | Readers see it, something is sent or deleted, or it cannot be undone | Publish, schedule, unpublish, **Save on a published post**, delete a post, series or upload, rename a slug, send the newsletter or digest, approve or delete comments and guestbook notes, subscriber changes, deploy, backups, keys, GitHub mirror | **No tool by default.** See the owner decisions below |
| **Never** | The agent's own limits and secrets | Its switches, caps, role permissions, model keys, tokens | Not representable |

### Auto-apply mode (to let it "make any edit a user can do")

Propose-then-apply is slow if you want the agent to just do the work. So a run can be started in **auto-apply**:
- Only for documents in `draft` status (the editor autosaves drafts only, so a draft is not live).
- A **revision is saved before the run starts**, and every applied action is one undo step, grouped per run.
- The banner shows **Undo run** as well as Pause and Stop.
- It never applies T2 site-wide or T3. It never touches a block the owner is typing in (base-hash check).
- Off by default; the owner turns it on per run, or sets a default in Settings → AI.

### Where "any edit a user can do" collides with the safety rules (owner decisions)

1. **T3 actions.** Publish, schedule, unpublish, delete, send, deploy, backups, keys, moderation. **Decided by the owner, 2026-12-13: (b) prepare only.** Options were:
   (a) no tool at all (strictest);
   (b) **prepare only**: the agent opens the publish dialog with the checks run and fields filled, and the owner presses the one button (recommended);
   (c) callable behind a confirmation card that restates the action, which is a human click, so in effect (b);
   (d) fully autonomous. Not recommended; if ever wanted it needs a per-action allowlist, dry run, rate limit and audit, and its own ADR.
2. **Published posts.** The editor autosaves only drafts, so on a published post **Save goes live**. Edits there are T3-adjacent:
   the agent stages them in the editor as proposals, and the owner's own Save publishes them, even in auto-apply mode.
3. **Auto-apply itself** departs from "propose then apply" for drafts. It is safe only because of the snapshot, undo and draft-only limit. Needs the owner's yes.
4. **Site-wide appearance and Home or Featured order** change what every reader sees, so they stay proposal-only.
5. **Moderation** (approve or delete comments and guestbook notes) is reader-visible, so T3.
6. **Self-modification** (agent changing its own switches, cap or permissions) is never allowed, even if asked.
7. **Running code** (the Run button on a code project) is not an edit; it is a sandbox job with quotas through the runner service, phase 6.
8. **Uploads**: adding an image to a draft is T1 with size caps; deleting an upload is T3.

## 11. Agent-driven motion

When the agent drives the UI the owner should see what it does, and it should feel like the product, not like things jumping.
Everything is time-based (the repo rule, so 60, 120 and 144 Hz agree), uses the existing motion kit (`--ease`, `--spring`,
`.k-halo`, `.k-bump`, `.k-rv`, `.k-ping`), animates only `transform` and `opacity`, and obeys `html[data-motion="reduce"]`.

| Layer | What the owner sees | Built from |
|---|---|---|
| **Free, from the same handlers** | A panel slides, a tab switches, a toast appears, a changed value bumps, exactly as when the owner clicks | The agent calls the same action as a button, so the existing animations run |
| **Presence banner** | In the editor chrome: "Assistant is editing, step label, Pause, Stop, Undo run"; a pinging dot while it runs. In the reader: "Showing you …" | `.k-ping`, `.k-halo`, a board to be drawn |
| **Target ring** | Before each action, the target gets a violet ring for about 300 ms and scrolls into view if off screen (violet, because the accent already means your own selection and focus) | `--vio` halo, the browser's smooth scroll |
| **Ghost cursor** | A small violet pointer glides between targets in about 320 ms (same timing as the Companion dock slide). Setting, default on; off under reduced motion | Web Animations API, `--ease` |
| **Text edits** | The Editor board's `.ai-ins` grows as the model streams, `.ai-del` shows struck text; on Accept the marks resolve with a short fade | Existing board classes, streamed arguments |
| **Block edits** | Insert rises (`.k-rv`); delete collapses its height; move is a FLIP animation so the reorder is legible | `.k-rv`, FLIP |
| **Explorer and project** | A new file's row appears and flashes in the accent; rename and move animate the row to its place | Same row animations as the user's |
| **Preferences** | The old and new values show, the changed value bumps; theme changes use the existing cross-fade | `.k-bump`, existing view transition |
| **Undo run** | Changes flash the reverse way, newest first; the banner confirms, with a toast only if the banner is out of view | One warm flash per block |

**Pacing.** Agent actions go through one queue with a short dwell per kind (time-based, longer for moves than for a panel
toggle). If many actions are queued they are batched into one highlight, so the animation never makes the agent slower than the
work. An owner setting, **Fast**, skips dwell and the cursor.

**Control.** Esc pauses. Typing or clicking in the area the agent is driving makes it yield (it never edits the block you are in).
Pause, Stop and Undo run are always on screen while it drives.

**Accessibility.** A polite live region announces what changed ("Assistant inserted a callout after section 2"). Keyboard focus
is not moved unless the owner asked. Under reduced motion there is no cursor and no animated scroll, and the ring becomes a
2 px outline for about 600 ms. Nothing flashes more than three times a second.

**Performance gate.** Benchmark B7 gains a case: a recorded 30-action agent sequence in a real browser at 60, 120 and 144 Hz,
with a limit on dropped frames and on layout work. Animations must not slow the owner's own Accept click, which keeps its
one-frame target.

**Board.** The states are drawn in `redesign/AgentMotion.dc.html` and approved (2026-12-22): resuming after you type is manual,
the pointer is on by default on desktop, marks and the Done banner stay until dismissed, and Undo run does not confirm.
How it is wired: ADR 2026-12-22-assistant-presence.

## 12. How the listed features map to this design

| Owner's list | Where it shows up here | Plan section |
|---|---|---|
| Tools, skills, harness | §1 registry, embedded skills, core and driver | 2, 3, 4 |
| Memory | §1 memory service, §8 `agent_memories` | 5 |
| SDK | `agent-*` crates, `frontend/lib/agent`, MCP server as the outward SDK | 6 |
| Persistence | §8, §4 fold of the log | 7 |
| Performance | §3 notes (no buffering, cached prefix), write-behind log | 8 |
| RAG | §5, with the corpus graph | 9 |
| Multi-type LLM agents | roles in the registry; `ModelPort` per role | 10 |
| Compaction, offloading, handles | context assembler, `agent_artifacts` | 11, 12 |
| Sandboxes | browser iframe and runner service only (phase 6) | 12 |
| Permissions, stop rules | policy and the state machine (§4) | 13 |
| Hooks, error recovery | driver hooks and the error classes | 26 |
| Sub-agents, routing | child runs, routing table | 18 |
| Tracing, evals | `agent_steps`, replay model | 14, 20 |
| Checkpoints, time travel | any step is a checkpoint, branch | 15 |
| Verifier | verifier in a fresh context before cards | 16 |
| Loop detection | detectors in the core | 17 |
| Parallel and speculative | parallel reads, candidates, prefetch | 19 |
| Semantic cache, replay | `agent_cache`, recorded model | 20 |
| Async wakeups | §6 | 21 |
| Idempotency, ledger | `agent_ledger` in §3 and §8 | 22 |
| Backpressure, quotas | semaphores, bounded stream, pool share | 23 |
| UI action layer, driving the UI | §10 | 31 |
| Agent-driven motion | §11 | 32 |
| Tool discovery and synthesis | `search_tools` and recipes in the registry | 27 |
| Credential broker, scrubbing | §9 | 24 |
| AST and schema validation | §9 checks | 25 |

## 13. Reusable crates: domain, ports, adapters

The harness is a family of crates that know nothing about posts or the editor (plan §33). genuine.dev is the first **host**. Arrows
are "depends on" and point inward; a CI script reads `cargo metadata` and fails on any arrow that is not drawn here.

```mermaid
flowchart TB
  subgraph HOST["Host: genuine.dev (not reusable)"]
    direction LR
    WIRE["infra/agent wiring<br/>config, tables, models"]
    DPACKS["Domain packs<br/>writing, reading, design,<br/>code, seo, repurpose"]
    HSPECS["AgentSpecs, skills,<br/>evals, UI manifest"]
  end
  subgraph INFRA["Infrastructure adapters, each optional"]
    direction LR
    MODEL["agent-model-rig"]
    STORE["agent-store-postgres"]
    MEM["agent-memory-pgvector"]
    SBX["agent-sandbox-http"]
    MCP["agent-mcp"]
    AXUM["agent-http-axum"]
    PACKS["agent-pack-web, sandbox,<br/>memory, ui, review"]
  end
  subgraph APP["Application"]
    direction LR
    RUNTIME["agent-runtime<br/>driver, scheduler, hooks,<br/>CPU pool, verifiers"]
    PORTS["agent-ports<br/>ModelPort, Tool, RunStore,<br/>Sandbox, Clock, ..."]
  end
  subgraph DOMAIN["Domain: pure, no IO"]
    direction LR
    CORE["agent-core<br/>reducer, policy, stop rules,<br/>handles, proposals"]
    SPEC["agent-spec<br/>AgentSpec"]
    PACK["agent-pack<br/>manifest, capabilities"]
  end
  TEST["agent-testkit<br/>fakes, fault injection, golden traces"]
  HOST --> INFRA
  HOST --> RUNTIME
  INFRA --> PORTS
  RUNTIME --> PORTS
  RUNTIME --> SPEC
  RUNTIME --> PACK
  PORTS --> CORE
  SPEC --> CORE
  PACK --> SPEC
  TEST -.-> PORTS
  TEST -.-> RUNTIME
```

**Reading it.** `agent-core` can be compiled and tested with no async runtime, no database and no network. Adapters implement ports
and never see each other. The host decides which adapters, packs and specs to plug in. A second host (`agent-example-host`, a toy
notes app) lives in the repo and is built in CI to prove the crates stay reusable.

## 14. Writing-assistant pipelines

Three pipelines carry most of the second feature batch (plan §34). The first is the shared safety loop: **nothing the agent
proposes reaches a card without passing it**.

```mermaid
flowchart LR
  A["Proposal from model<br/>(edit, block, SVG, choreography)"] --> B["Parse with codec<br/>and directive registry"]
  B -->|diagnostics| C{"Deterministic<br/>repair possible?"}
  C -->|yes| D["Apply fix<br/>(close fence, fix name)"]
  C -->|no| E["Model repair with<br/>diagnostic and spec<br/>max 3 rounds"]
  D --> B
  E --> B
  B -->|clean| F["Design verifiers<br/>tokens, stroke, contrast,<br/>sanitizer"]
  F --> G["A11y and motion audit<br/>alt, desc, reduced motion"]
  G --> H["Per-block diff card<br/>Accept, Reject, Tweak"]
  H -->|Tweak| I["Child run on one block<br/>cheap model"]
  I --> A
  E -->|3 rounds failed| X["Card not shown;<br/>reason in trace"]
```

The second is **code into a draft** (W13): every snippet must come from the source, so the draft cannot contain invented code.

```mermaid
sequenceDiagram
  autonumber
  participant O as Owner
  participant A as Agent run
  participant R as Reader tool<br/>(GitHub read-only or code project)
  participant S as Secret scrubber
  participant V as Snippet verifier
  participant E as Editor
  O->>A: "Write this up from commit abc"
  A->>R: read_github_diff (repo on allowlist)
  R->>S: diff text
  S-->>A: scrubbed diff as handle
  loop per file, in parallel, capped
    A->>A: summarise_file (cheap model)
  end
  A->>A: outline then draft with steps, callout, diff fences
  A->>V: every code snippet
  V->>V: must appear verbatim in the source handle
  V-->>A: pass, or list of invented lines
  A->>E: proposal parts (block diff cards)
  E-->>O: accept, reject or tweak per block
```

The third is the **screenshot loop** (W20, phase 6): deterministic checks decide; the vision model only advises.

```mermaid
flowchart TB
  P["Draft revision"] --> L["Signed preview link<br/>expires in minutes"]
  L --> B["Preview service<br/>headless browser, beside the runner"]
  B --> M["Matrix: 390, 768, 1280 px<br/>light, dark, motion on, reduced"]
  M --> D["Deterministic checks<br/>overflow, clipped text,<br/>contrast, axe"]
  M --> I["Screenshots stored as handles<br/>cached by content hash"]
  I --> VM["Vision model critique<br/>advice only"]
  D --> J{"Issues?"}
  VM --> J
  J -->|yes, round under 3| R["Agent revises<br/>proposal"]
  R --> P
  J -->|no, or 3 rounds| Z["Report on the card<br/>with images"]
```

## 15. AgentSpec, packs and MCP composition

Agents are data, tools come in packs, packs come in domains (plan §36). The composer runs once at startup and again on reload.

```mermaid
flowchart LR
  subgraph FILES["Files (versioned, hashed)"]
    PT["pack.toml<br/>tools, needs, tier defaults"]
    SP["specs/*.toml<br/>AgentSpec"]
    SK["skills/*.md"]
    EV["evals and golden traces"]
  end
  subgraph MCPIN["MCP servers (HTTP only)"]
    M1["Server A<br/>allowlisted tools,<br/>pinned schema hash"]
  end
  FILES --> COMP["Composer<br/>agent-pack"]
  MCPIN -->|mounted as a pack| COMP
  PORTSIN["Host ports available<br/>Sandbox, Fetch, Embedder, ..."] --> COMP
  POLICY["Host policy table<br/>tier ceilings, kill switches"] --> COMP
  COMP -->|missing capability,<br/>name clash, ceiling breach| ERR["Startup refuses,<br/>names the cause"]
  COMP --> CS["CompiledSpec per agent<br/>schemas parsed, prompt segments hashed"]
  CS --> SWAP["arc-swap pointer<br/>lock-free reads, hot reload"]
  SWAP --> RUN["Run actors"]
  COMP --> OUT["MCP server out<br/>chosen packs only"]
```

**Reading it.** An agent can use only what its spec lists and what the composer accepted. A changed MCP tool schema changes its hash,
which disables that tool until the owner approves. The same composed registry serves the editor agent and the outward MCP server, so
the policy is applied once.

## 16. Concurrency model

Runs are actors; I/O runs on tokio's work-stealing scheduler; CPU work goes to a bounded work-stealing pool; the log is written in
groups (plan §37).

```mermaid
flowchart TB
  REQ["HTTP request<br/>deadline attached"] --> ADM["Admission<br/>memory governor,<br/>adaptive provider limit,<br/>per-owner and per-IP tokens"]
  ADM -->|refuse with retry-after| SHED["Load shedding<br/>background first"]
  ADM --> Q["Priority queues<br/>interactive, edit, check, background<br/>weighted fair, aging"]
  Q --> ACT["Run actors<br/>one task per run, bounded mailbox,<br/>reducer is single-threaded per run"]
  ACT --> IO["Async I/O on tokio workers<br/>model stream, HTTP, Postgres, runner"]
  ACT --> CPU["CpuPool (rayon, bounded)<br/>chunk, diff, lint, layout,<br/>claims, re-rank, hash"]
  ACT --> BLK["Blocking pool, capped"]
  ACT -->|events| GC["Group-commit writer<br/>one INSERT per few ms"]
  GC --> PG[("Postgres<br/>agent_steps")]
  Q -.->|interactive waits:<br/>cancel at step boundary| ACT
  TOK["Cancellation token tree<br/>client, run, effect, child run, CPU job"] -.-> ACT
  TOK -.-> CPU
  TOK -.-> IO
```

**Reading it.** Because each run owns its state, there is no lock around run state to contend on. CPU-bound work never runs on async
workers, so the event loop stays responsive (B14). When an interactive request waits, background runs are cancelled at their next
step boundary and resume later from the log. A dropped browser connection cancels everything the run started.

## 17. Insights pipeline

Facts from SQL and Rust, words from the model, one table every screen reads (plan §38).

```mermaid
flowchart LR
  subgraph SRC["Sources (rollups and indexes, never raw events on a request)"]
    D1["documents, revisions"]
    D2["analytics rollups,<br/>referrers, searches"]
    D3["links graph, embeddings,<br/>claims"]
    D4["ops: backups, spend,<br/>deploys, errors"]
    D5["assistant: runs, proposals,<br/>evals"]
  end
  EV["domain_events<br/>(saved, published, ...)"] --> DET
  SRC --> DET["Detectors<br/>deterministic, per-detector time limit,<br/>background priority class"]
  DET --> FACTS["Facts<br/>numbers with the query that made them"]
  FACTS --> RANK["Rank, dedupe by key,<br/>suppress, min sample"]
  RANK --> TBL[("insights<br/>state, valid_until")]
  TBL --> PH["Phrasing<br/>template (AI off) or model,<br/>cached by hash of facts"]
  PH --> VER{"Number and post<br/>verifier"}
  VER -->|every number in facts| OUT["Insight text"]
  VER -->|not| TPL["Fixed template"]
  OUT --> S["Surfaces<br/>home, Library, Analytics chip,<br/>editor list, Graph, Calendar,<br/>Settings banner, inbox, ⌘K"]
  TPL --> S
  S --> ACT["Owner action<br/>deep link or prepared run<br/>(proposals, never applied alone)"]
  ACT --> EVT[("insight_events")]
  S --> EVT
  EVT --> LEARN["Acted-on rate per detector<br/>demote or suggest turning off"]
  LEARN --> RANK
```

## 18. The write path with the additive data changes

What changes in the blog's own model, and what does not (plan §39). The document stays one mutable row with snapshots; the new parts
are a version check, provenance, and a single "something changed" event inside the same transaction.

```mermaid
flowchart TB
  subgraph WRITERS["Anything that changes a document"]
    W1["Editor save<br/>(owner)"]
    W2["Accept a proposal<br/>(editor applies)"]
    W3["Restore revision"]
    W4["Importer, seeder,<br/>backup restore"]
  end
  WRITERS --> REPO["Repository: save / lifecycle<br/>one transaction"]
  REPO --> CAS{"version =<br/>expected_version?"}
  CAS -->|no| CONF["Conflict response<br/>editor shows 'changed elsewhere'"]
  CAS -->|yes| TX
  subgraph TX["Same transaction"]
    DOC[("documents<br/>version + 1")]
    REV[("document_revisions<br/>source, run_id")]
    EVT[("domain_events<br/>append-only")]
    OB[("outbox<br/>email intents")]
  end
  EVT --> C1["Consumer: link index"]
  EVT --> C2["Consumer: embeddings"]
  EVT --> C3["Consumer: claims index"]
  EVT --> C4["Consumer: insights"]
  EVT --> C5["Consumer: GitHub mirror,<br/>feeds, cache"]
  CUR[("event_cursors<br/>one per consumer")] -.-> C1
  CUR -.-> C2
  CUR -.-> C3
  CUR -.-> C4
  RUN["Agent run start"] -->|pin snapshot| REV
  UNDO["Undo run"] -->|restore pinned revision<br/>= the compensation| REPO
```

## 19. Chat: a conversation is a thread of runs

One thread model behind four views; the transcript is a join, not a copy (plan §41).

```mermaid
erDiagram
  ai_conversations ||--o{ ai_messages : has
  ai_messages ||--o| ai_messages : "parent (branch)"
  ai_messages }o--o| agent_runs : "run_id"
  agent_runs ||--o{ agent_steps : "append-only log"
  agent_runs ||--o{ agent_proposals : produces
  agent_runs ||--o{ agent_artifacts : "handles"
  ai_conversations {
    uuid id
    text scope "global or document"
    uuid document_id
    text mode "ask edit auto"
    bool pinned
    timestamptz archived_at
    text summary
    text agent_spec
  }
  ai_messages {
    uuid id
    uuid conversation_id
    text role
    text content
    uuid run_id
    uuid parent_message_id
    jsonb attachments
    timestamptz queued_at
  }
  agent_steps {
    uuid run_id
    int seq "resume from last seq"
    text kind
    jsonb payload
  }
```

```mermaid
sequenceDiagram
  autonumber
  participant O as Owner
  participant UI as Chat view (page, tab, ⌘K, phone)
  participant API as Thread API
  participant R as Run actor
  participant L as agent_steps log
  O->>UI: types, mentions a post, presses ⌘Enter
  UI->>API: send(conversation, text, mode, tier)
  API->>L: append message, start or continue run
  API-->>UI: stream, each event has seq
  R->>L: steps, tool calls, proposals
  L-->>UI: step lines, text, proposal cards
  O--xUI: closes the tab
  Note over R,L: the run keeps going
  O->>UI: reopens
  UI->>API: attach(conversation, last_seq)
  API->>L: read from last_seq
  L-->>UI: missed events, then live
  O->>UI: edits an earlier message
  UI->>API: send(parent_message_id)
  Note over API,L: a branch: new run forks from the log
```

## 20. Settings map

Where each agent setting lives, and what each section can and cannot do (plan §42).

```mermaid
flowchart LR
  subgraph SET["Settings → AI"]
    direction TB
    S1["1 Overview<br/>master switch, spend, pause all"]
    S2["2 Features<br/>switches per place"]
    S3["3 Models and routing<br/>role to model, fallbacks, prices"]
    S4["4 Limits and budgets<br/>per run, per feature, alerts, at the cap"]
    S5["5 Permissions<br/>tier table, kill switches, allowlists"]
    S6["6 Memory<br/>approvals, style sheet, forget"]
    S7["7 Agents and skills<br/>specs, versions, instructions"]
    S8["8 Tools and MCP<br/>packs, servers, tokens"]
    S9["9 Insights"]
    S10["10 Presence and motion"]
    S11["11 Chat"]
    S12["12 Data and privacy"]
    S13["13 Quality<br/>evals"]
    S14["14 Capacity"]
  end
  SET --> VAL["AgentSettings<br/>typed, validated on the server"]
  VAL --> STORE[("site_settings<br/>agent_settings")]
  VAL --> AUD[("audit_events<br/>who, what, previous value")]
  STORE --> SWAP["Atomic swap<br/>no restart"]
  SWAP --> POL["Policy table, routing,<br/>limits, kill switches"]
  POL --> RT["Run actors read it<br/>on every call"]
  S8 --> TOK[("agent_tokens<br/>hashed, scoped")]
  POL -.->|can only reduce power,<br/>never add a tool for publish,<br/>delete, send, deploy| NEVER["Hard limits in code"]
```

## 21. Adding a directive: one entry, derived everything

Why a new `:::` block is supported by the agent without extra work (plan §34.0.1).

```mermaid
flowchart TB
  E["Registry entry<br/>name, since, summary, when_to_use,<br/>args, children, example, a11y, fallback, design"]
  E --> R["Renderer dispatch<br/>and codec parser"]
  E --> SCH["propose_block schema<br/>(oneOf case)"]
  E --> IDX["Prompt index line<br/>fixed order, cache-stable"]
  E --> DESC["describe_directive(name)<br/>full entry on demand"]
  E --> LINT["Linter rules<br/>and repairs"]
  E --> MENU["Slash menu,<br/>block picker, preview"]
  E --> FB["Fallbacks: plain text,<br/>feeds, print, Dev.to"]
  E --> AUD["A11y, motion and<br/>design verifiers"]
  E --> EVAL["Generated eval case<br/>from the example"]
  E --> MAN["UI manifest and docs"]
  CI{"CI: entry complete,<br/>example parses, renders,<br/>lints clean, eval passes"}
  EVAL --> CI
  R --> CI
  CI -->|fail| BLOCK["Build fails"]
```

## 22. Adding new functionality: three lanes

How a new block, recipe or skill gets into the product, and where the agent stops (plan §43).

```mermaid
flowchart TB
  O["You: 'I want a pros and cons block'"] --> A["Assistant drafts a registry entry<br/>name, args, example, a11y, fallback"]
  A --> V["Entry validator<br/>(same checks as CI, pure Rust)"]
  V -->|incomplete| A
  V --> Q{"Can it be built from<br/>existing blocks?"}
  Q -->|yes: Lane A| T["Template of Markdown and<br/>registered directives,<br/>name prefixed x-"]
  T --> P["Preview: light, dark, phone<br/>design and a11y verifiers"]
  P --> AC{"You accept?"}
  AC -->|yes| DB[("custom_directives")]
  DB --> PRE["Pre-expansion at render<br/>depth 3, size cap, no raw HTML"]
  PRE --> LIVE["Live now, in editor and site,<br/>agent supports it at once"]
  Q -->|no: Lane B needs new markup or behaviour| BR["Directive brief<br/>(complete registry entry + acceptance tests)"]
  BR --> PREP["Prepare only: copy, or prefilled<br/>issue or branch dialog; you press"]
  PREP --> DEV["Development agent on a branch<br/>renderer, SCSS, codec, board, parity"]
  DEV --> CI{"CI: one-entry rule,<br/>generated agent eval"}
  CI -->|pass| REV["You review and merge"]
  REV --> DEP["Normal deploy"]
  DEP --> LIVE
  Q -->|interactive: Lane C| W["Sandboxed widget<br/>tests pass first, no network"]
  W --> P
```

## 23. Workflows and scheduling

A workflow is data with a trigger; a slot is a unique fact; results are proposals (plan §45).

```mermaid
flowchart TB
  subgraph TRIG["Triggers"]
    T1["Manual, /run, ⌘K"]
    T2["Schedule<br/>cron + IANA zone"]
    T3["Event<br/>domain_events, ops"]
    T4["State / idle<br/>insights, draft age"]
    T5["Chained"]
    T6["Inbound<br/>scoped token, 30 an hour"]
  end
  T2 --> CALC["Schedule maths (pure)<br/>DST, missed and overlap policy"]
  CALC --> SLOT[("agent_workflow_slots<br/>unique key = workflow + due time")]
  T3 --> EVK["Run key = event id"]
  T4 --> EVK
  T1 --> RUNQ
  T5 --> RUNQ
  T6 -->|"hash only stored, 404 for any refusal"| EVK
  SLOT -->|claim, SKIP LOCKED| RUNQ["Admission<br/>background class, caps,<br/>quiet hours hold, pause all drops,<br/>share of the monthly cap"]
  EVK --> RUNQ
  RUNQ -->|refused / overlap skip| LOG["Recorded as skipped"]
  RUNQ --> RUN["Workflow run<br/>version hash recorded"]
  RUN --> STEPS
  subgraph STEPS["Steps (bounded DAG)"]
    direction LR
    S1["check<br/>no model spend"] --> S2["agent<br/>AgentSpec"] --> S3{"branch<br/>on facts"}
    S3 -->|map, capped| S4["per item"]
    S3 --> S5["wait<br/>timer, event, owner"]
    S4 --> S6["prepare (T3)<br/>or notify"]
    S5 --> S6
  end
  TIM[("agent_workflow_timers<br/>durable, position as JSON")] -.-> S5
  STEPS --> OUT["Proposals, insights, drafts,<br/>digest, prepared dialog"]
  OUT --> INBOX["Inbox, notifications"]
  INBOX --> YOU["You accept, or press the final button"]
  STEPS -->|3 failures in a row| OFF["Auto-disabled,<br/>inbox says why"]
  NEVER["No apply, publish, delete,<br/>send or deploy tool exists<br/>for a workflow"] -.-> STEPS
```

```mermaid
stateDiagram-v2
  [*] --> Draft: written or drafted from chat
  Draft --> Validated: schema, DAG, caps, tier ceiling, cycle check
  Validated --> DryRun: recorded responses, cost estimate
  DryRun --> Validated: edit
  DryRun --> Enabled: you enable
  Enabled --> Running: trigger and admission
  Running --> Waiting: wait step (timer, event, owner)
  Waiting --> Running: woken
  Running --> Enabled: finished
  Running --> Enabled: failed, backoff
  Enabled --> Disabled: 3 failures, or you pause
  Disabled --> Enabled: you re-enable
  Enabled --> Draft: new version (restoring one is a new version)
```

## 24. Floating panel and page context

The panel is mounted once in the admin shell. Pages do not own it; they register a context provider. Placement and persistence reuse the Companion's code (moved to `lib/floating/`).

```mermaid
flowchart LR
  subgraph Shell["Admin app shell (stays mounted across routes)"]
    PANEL["Assistant panel<br/>launcher, compact, expanded, docked, sheet"]
    PLACE["placement and snap<br/>fx, fy, size, state, pin<br/>(localStorage)"]
    REG["Context registry<br/>page id to provider"]
    TRANS["Transcript, composer<br/>shared with Assistant page"]
  end
  subgraph Pages["Pages"]
    ED["Editor<br/>selection, block"]
    INS["Insights<br/>insight, facts"]
    OTH["Analytics, Comments,<br/>Calendar, Settings"]
  end
  ED -->|register provider| REG
  INS -->|register provider| REG
  OTH -->|register provider| REG
  REG -->|chip, removable| PANEL
  PLACE <--> PANEL
  PANEL --> TRANS
  TRANS -->|send| API["POST message to a thread of runs"]
  API -->|events| TRANS
  API -->|proposal events| ACT["UI action layer<br/>shows the proposal on the block,<br/>card or setting"]
  ACT --> ED
  ACT --> INS
```

```mermaid
stateDiagram-v2
  [*] --> Launcher
  Launcher --> Compact: click, Cmd+Shift+A, Ask about this
  Compact --> Expanded: expand, double-click header
  Expanded --> Compact: collapse
  Compact --> Docked: drop in the dock zone
  Expanded --> Docked: dock
  Docked --> Compact: undock, drag out
  Compact --> Launcher: minimise, Esc
  Expanded --> Launcher: minimise
  Docked --> Launcher: minimise
  Launcher --> Sheet: phone width
  Sheet --> Launcher: swipe down
```

Move and dock are compositor-only (`translate3d`); the panel is lazy-loaded on first open; the transcript is virtualised. See plan §52 for budgets.

## 25. Heartbeats, progress and stall detection

```mermaid
sequenceDiagram
  participant UI as Panel or page
  participant API as Run stream
  participant RT as Runtime step
  UI->>API: send message
  API-->>UI: accepted (optimistic tick becomes running)
  RT->>API: step started (note)
  loop every 5 s while the step runs
    RT->>API: heartbeat (note, done, total?)
    API-->>UI: heartbeat
  end
  RT->>API: partial result (card)
  API-->>UI: partial result shown now
  Note over UI: no heartbeat for 30 s
  UI->>UI: show stalled, stop the ring, offer retry step, stop, trace
  RT->>API: step finished
  API-->>UI: step done, next step or proposal
```

The UI decides slow versus stuck from heartbeat age only. ETA is a p50 to p90 range from `run_stats`. See plan §53.

## 26. Library lifecycle, clearing and the review loop

```mermaid
stateDiagram-v2
  [*] --> Draft: you write it, or the assistant drafts it
  Draft --> Validated: schema, lint, capability check (instructions only? no new tier?)
  Validated --> Tested: sample tasks, dry run on recorded responses
  Tested --> Pending: waits for you (permission summary shown)
  Pending --> Active: you turn it on
  Pending --> Active: low-risk and you allowed turn on and tell me (Undo 30 days)
  Active --> Active: new version (content hash), runs record the version
  Active --> Retired: you turn it off or roll back
  Retired --> [*]
```

```mermaid
flowchart LR
  CLEAR["Clear or forget<br/>(you choose what)"] --> TRASH["Trash<br/>30 days, restorable"]
  TRASH -->|purge job| GONE["Deleted"]
  GONE --> EMB["embedding removed"]
  GONE --> FTS["search entries removed"]
  GONE --> CACHE["semantic cache entries<br/>derived from it removed"]
  GONE --> BKP["gone from backups at<br/>the next rotation"]
  RUNS["Run traces and costs"] -.kept by default.-> KEEP["spend and evals stay honest"]
```

```mermaid
flowchart LR
  MATRIX["Screens x sizes x themes x states"] --> RENDER["Render and screenshot"]
  RENDER --> DET["Deterministic detectors"]
  RENDER --> VIS["Vision review with cited evidence"]
  DET --> GROUP["Group by root cause"]
  VIS --> GROUP
  GROUP --> CONTENT["Your content: editor proposals"]
  GROUP --> BOARD["Board mockups: prepared PR"]
  GROUP --> BRIEF["Product code: bug brief for a development agent"]
  BRIEF --> DEV["Development agent opens a PR"]
  DEV --> CI["CI and parity are the gate"]
  CI --> RENDER
```

## 27. Undo journal, resume and retry

```mermaid
sequenceDiagram
  participant You
  participant UI as Editor and panel
  participant API
  participant DB as Postgres
  You->>UI: Accept a proposal
  UI->>API: accept (idempotency key, expected version)
  API->>DB: one transaction: apply edit, bump version, write action_journal (before, after)
  API-->>UI: applied
  You->>UI: Undo
  UI->>API: undo entry N (key)
  API->>DB: check target unchanged since N
  alt unchanged
    API->>DB: apply inverse, write inverse entry (Redo = undo of this)
  else you edited it since
    API->>DB: undo what still applies, record skipped blocks
  end
  API-->>UI: result with what was skipped and why
```

```mermaid
stateDiagram-v2
  [*] --> Running
  Running --> Running: step done, lease renewed by heartbeat
  Running --> Interrupted: crash, deploy drain, lease lapsed
  Interrupted --> Running: another worker takes the lease, replays the ledger (max 3 automatic)
  Interrupted --> NeedsYou: resumed 3 times, or draft changed
  Running --> Retrying: transient failure on a safe step
  Retrying --> Running: backoff with jitter, max 3
  Retrying --> NeedsYou: tries used, same failure 3 times, or a refusal
  Running --> Waiting: circuit open (provider down)
  Waiting --> Running: circuit closes
  NeedsYou --> Running: Retry this step, Resume from step N
  NeedsYou --> [*]: Stop
  Running --> [*]: done
```

See plan §56 for the rules and budgets.
