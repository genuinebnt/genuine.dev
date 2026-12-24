# Agent harness: contracts, layers and registration

The agent harness is a set of Rust crates under `backend/crates/agent-*` that any app can use. genuine.dev is the first host. This page
says what a host may rely on (the contract), how the crates map to domain-driven design and clean architecture, and what a host
**registers** (tools, skills, prompts, roles, instructions) instead of the library hard-coding it. The plan is
[AGENT-PLAN.md](AGENT-PLAN.md) §33 (crates) and §36 (specs and packs); this page is the reference for what exists now.

## 1. Layers (clean architecture)

Dependencies point inward. `scripts/check-agent-crates.py` fails CI when they do not.

| Layer | Crate | Contains | May depend on | Status |
|---|---|---|---|---|
| Domain | `agent-core` | Run state machine, events and effects, policy, stop rules, stagnation detectors, ids, tool descriptors, canonical hashing | serde, uuid, thiserror (schemars behind the `schema` feature) | built, 68 tests |
| Application | `agent-ports` | Traits for everything outside: model, tools, run store, clock, budget gate, outside-event inbox, stream sink | `agent-core` | built |
| Support | `agent-testkit` | Fakes: clock, scripted model, in-memory store, scripted tools | core, ports | built, 7 tests |
| Application | `agent-runtime` | Run driver: carries out effects, budget gate before every model call, side-by-side server tools with timeout and size cap, owner and client waits, Stop at any moment, wall-clock limit, resume from the log. Side-effect ledger (§22), skill and prompt catalogues, and tool hooks (§26) built; quotas still to come | core, ports | built, 17 tests (§4, §13) |
| Domain | `agent-spec` | `AgentSpec` (TOML), validation, limits over the host's defaults | core | built, 5 tests (§36) |
| Domain | `agent-pack` | Pack manifests, composition (capability and clash checks), registry cross-check, `compile` of a spec against the host's caps | core, spec | built, 10 tests (§36) |
| Adapters | `agent-model-rig`, `agent-store-postgres`, `agent-http-axum` | The only crates that may name sqlx, axum, rig or an HTTP client | ports, core | `agent-store-postgres` and `agent-model-rig` built; `agent-http-axum` planned |
| Adapter | `agent-wasm` | The wasmi interpreter that runs a contract's `wasm` tools: fuel, deadline, memory and call limits, no host access beyond the imports the contract declares (ADR 2026-12-21-wasm-tools) | domain, ports | built, 17 tests |
| Example | `agent-example-host` | A tiny notes app: one pack of three tools, one spec, host caps; its walkthrough test runs an agent end to end through the public API | everything | built, 2 tests |

**Banned on purpose.** The domain crate may not depend on a database, web framework, model SDK, HTTP client, async runtime or thread pool,
even indirectly. The application layer may not depend on a database, web framework or model SDK. No agent crate may depend on genuine.dev's
own crates, and **no non-test source in an agent crate may name the host's own concepts** (blog, post, slug, editor, newsletter). Those are
checked by the script, not by review.

## 2. Domain-driven design vocabulary

| DDD term | In the harness |
|---|---|
| **Aggregate root** | `Run`. All change goes through `step(run, event, config)`; nothing mutates a run any other way. |
| **Value objects** | `RunId`, `CallId`, `RoleId`, `ToolName`, `Ref`, `Usage`, `Limits`, `ToolCall`. Validated on construction ("parse, don't validate"). |
| **Domain events** | `Event`. The run log is the sequence of events; a run is rebuilt by `fold`, and replay equals live (tested). |
| **Commands as data** | `Effect`: what the driver must do next. The domain returns effects and never performs them. |
| **Domain services** | `Policy::authorize`, `Detector` (stagnation), `check_limits`. Pure. |
| **Repository** | `RunStore` (port). The domain never sees a database. |
| **Anti-corruption layer** | A host adapter that turns its own world (documents, users, permissions) into tools, roles and context. |
| **Ubiquitous language** | Run, step, effect, proposal, tool, role, policy, budget. The host's words stay in the host. |

Invariants that the types and tests hold: a run is in exactly one state; a terminal state ignores later events; a denied or unknown call never
runs; `EffectClass` has no variant for publish, delete, send or deploy, so no tool can claim one; limits are checked on every step; the same
stagnation pattern is nudged once and then stops the run. An answer that says a change was made when no tool was called for
one (`ModelFinished.unmade_change`) is sent back once in the same way; the second answer stands.

## 3. The wire contract (schema)

Everything a client or another service sends or receives is a serde type in `agent-core`. With the `schema` feature those types also produce
JSON Schema (draft 2020-12), committed as `backend/crates/agent-core/contract/agent-wire.schema.json`, versioned by `CONTRACT_VERSION`.

- **Entry points:** `Event`, `Effect`, `Run`, `Message`, `Policy`, `Limits`, `StopReason`, `ToolDescriptor`.
- **Drift check:** `cargo test -p agent-core --features schema` fails when the types and the committed file differ. Regenerate with
  `UPDATE_CONTRACT=1 cargo test -p agent-core --features schema`, and bump `CONTRACT_VERSION` in the same change (major for a removed or
  retyped field, minor for an added optional one). CI runs this test.
- **TypeScript:** the browser types are generated from this file, not written by hand (planned, §33).
- **Database:** tables and columns use the `agent_` prefix; migrations are additive and numbered after the latest on master (planned with the Postgres adapter).
- **Stored events** are the same JSON, so an upcaster is needed only when the contract changes in a breaking way (§35).

## 4. What a host registers

The library ships mechanism, never content. A host plugs these in at startup; a missing or conflicting registration is a **startup error**,
not a runtime surprise (§36 rule 2).

| Kind | Registered as | Checked by | Status |
|---|---|---|---|
| **Tools** | A `ToolDescriptor` (name, effect class, site, limits, idempotency) in the `Registry`, plus an implementation of the `Tool` port | `Registry::build` rejects duplicate names, zero limits and any tool whose first word is in the verbs the host reserves (the genuine.dev host reserves publish, schedule, delete, send, deploy) | built |
| **Roles and RBAC** | A `RolePolicy` per role in the `Policy` table: which tools, which effect classes, whether the owner must approve | `Policy::authorize`, default deny, in a fixed order that tests pin | built |
| **Model** | An implementation of `ModelPort` | The scripted model in the testkit | port built, rig adapter planned |
| **Storage** | An implementation of `RunStore`, and of the traits in `agent_ports::stores` for what is kept besides runs (conversations, memories, proposals and page search so far) | The in-memory store in the testkit enforces ordering | port built, `agent-store-postgres` built (tables `agent_runs`, `agent_run_steps`; one transactional insert that only accepts the next sequence number) |
| **Agents** | An `AgentSpec` (TOML): role, route, allowed packs and tools, tier ceiling, limits, stop rules | `AgentSpec::from_toml` validates; `compile` refuses a ceiling or limit above the host's caps and an unknown pack or tool | built (`agent-spec`, `agent-pack`); the CI job over the host's real specs is open |
| **Packs** | A `pack.toml` plus its tools: capabilities it needs, tier and effect class per tool | `PackSet::compose` refuses a missing capability or a name clash; `check_against` refuses an effect class that differs from the host registry | built (`agent-pack`) |
| **Skills** | `SKILL.md` files the host provides through a skill source | Lint: front matter, size, Verification section, referenced tools exist (§3, §54) | built: `SkillSource` port, `agent-spec::skill`, `SkillCatalogue` (the `load_skill` tool is the host's, not built) |
| **Prompts and instructions** | Versioned prompt segments (system, style, task) the host provides through a prompt source; owner-editable ones are data with versions | Segment hashing for the prompt cache; lint for unknown placeholders (§36, §54) | built: `PromptSource` port, `agent-spec::prompt`, `PromptCatalogue` (owner-editable versions are the host's data, not built) |
| **MCP servers** | Mounted as a pack with an allowlist and pinned schemas | Changed schema disables the tool until approved (§36) | planned (P5) |

**Who may do it is the host's call, and in genuine.dev only an admin may.** The crates know agent roles, never people: a host builds outside events (`Inbound`) only after authenticating its own admin, so no event can carry an identity (plan §58.5).

**Rules that never bend, whatever a host registers:** a spec cannot raise its own tier ceiling (the host policy caps it); a tool absent from
every pack a spec lists does not exist for that agent; nothing registers an effect that publishes, schedules, deletes, sends or deploys, so
those stay prepare-only with the owner pressing the final button (§0, §31).

## 5. Writing a second host

The example host (`backend/crates/agent-example-host`) is the walkthrough: a notes app with a pack of three tools (two reads, one proposal),
one spec and the host's caps. Read `src/lib.rs` for what a host provides and `tests/walkthrough.rs` for the wiring: register tools, compose packs
against the host's capabilities, check them against the registry, compile the spec, run. It runs in CI against the in-memory store and a
scripted model, and is the proof that nothing in the crates assumes a blog.
