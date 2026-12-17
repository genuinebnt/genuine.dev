# Agent P0 findings (read-only spike)

Date: 2026-12-17. Scope: the P0 questions of [AGENT-PLAN.md](AGENT-PLAN.md) that can be answered by reading the dependency sources
already in `Cargo.lock` and the repository. **Nothing was run against a provider and no code was written.** Anything not verified is
marked so. Crate facts come from the source of `rig-agent 0.46.0`, `rig-core 0.46.0` and `sqlx 0.9.1` as fetched with `cargo fetch --locked`.

## Answers

| Question (plan section) | Finding | Effect on the plan |
|---|---|---|
| Can `rig-agent` pause between tool calls, so a client (editor) tool can answer later? (§4) | **Yes, by design.** `rig-agent` has a step-driven `AgentRun`: `next_step()` returns `CallModel`, `CallTools { calls }` or `Done`, and the caller feeds results back with `model_response`, `answer` or `answer_all`. The run state is `Serialize + Deserialize` and `Agent::resume` continues it (format-versioned: a resume is refused if the format differs). | The planned fallback ("call completion directly") is **not needed**. Our `agent-core` reducer and a rig `AgentRun` are the same shape. Open design choice: keep our own state machine and use rig only as the model adapter (recommended, so the core stays free of `rig`), or persist rig's run state. Either way a pause for an editor tool is supported. Unverified: behaviour of `answer_all` with parallel calls under our cancel rules. |
| Can it stream tool events and take cache markers? (§4, §8) | **Cache markers: yes.** `rig-core` has `CachePoint { Tools, System, Messages(n), … }` on the completion request, supported by the Anthropic adapter and the OpenAI Responses adapter (their code references `cache_points`). Streaming exists (`streaming.rs`, `MultiTurnStreamItem`). Hooks can inspect each completion and **stop a run before a call** (`Stop(reason)`). | The prompt-cache ordering in §8 (tools, then system, then history) maps directly onto `CachePoint`. The budget gate can also live as a rig hook, but the plan keeps it in our core so it applies with any provider. Unverified: whether partial tool-call arguments are exposed while streaming (needed for §37.3 "start a read tool early"). |
| Record and replay of provider calls? (§44, §14) | `rig-agent` documents recording through `rig_core::serve::Recorder` with replay adapters in a separate crate, `rig-cassette` (not in our lockfile). | Our `agent-testkit` cassettes can follow that interface or stay our own. Decide in P1; check `rig-cassette` licence and maturity first. |
| MCP crate and licence (§36) | `rig-agent` says MCP integration is the native-only `rig-rmcp` crate, which wraps the official `rmcp`. `rig-agent` and the rig crates here are **MIT**. The licence of `rmcp` and `rig-rmcp` is **not yet checked**. | P5 can use `rig-rmcp` or `rmcp` directly; decide after the licence check. |
| Can the crates keep their own migrations beside the host's? (§33) | **Yes.** `sqlx` 0.9's `Migrator` has `dangerous_set_table_name` (and schema-qualified names), plus `ignore_missing` and locking options, so a crate can run its migrations in its **own version table** without colliding with the host's `_sqlx_migrations`. The repo's "never fill gaps" rule applies to the host's numbering only. | Keep the plan's fallback (the crate exposes SQL files the host copies into its numbered migrations) as the **default**, because the host's CI check (`check-migrations.py`) reads one folder; use the separate table for other hosts. The name says "dangerous", so wrap it in one reviewed function. |
| `dyn` ports and async traits? (§33) | Native `async fn` in traits is **not dyn-compatible**. The repo today uses concrete impls behind generics (`impl RevisionRepository for PgRevisionRepository`). `async-trait` is already in the lockfile through dependencies. | Rule: **generic ports** for internal wiring (zero cost, no boxing), and a **boxed-future trait** only where a trait object is needed: `Tool` and `ModelPort` in registries. Decide whether to depend on `async-trait` or hand-write `Pin<Box<dyn Future>>` signatures; the second keeps `agent-core` free of macros. Not benchmarked. |
| Schema export for wire types (§6, §33) | Not investigated beyond noting `schemars` is the usual route. | Open. Check that `schemars` versions work with our serde attributes before choosing. |
| VM architecture and cores (§37) | `docs/DEPLOY.md`: Hetzner VM, **2 vCPU, 4 GB**, shared with anneal, Postgres and this site. CPU architecture is **not stated** in the repo, the images are built by CI for the VM, and a cloud session cannot reach the VM (proxy 403), so it is **unverified**. (This sandbox is x86_64 with 4 cores and is not the VM.) | **Plan change:** with 2 vCPU shared by four services, the planned CPU pool must be small. Defaults: tokio worker threads 2, **CPU pool 1 thread** (2 at most), DB pool as measured, and an explicit `parallel_tools` of 2 to 4. The memory governor budget stays at about 96 MB of the API's 256 MB. SIMD paths stay behind the benchmark gate and the scalar path is the default. Someone with access should run `uname -m` and `nproc` on the VM once. |

## Changes made to the plan because of this

1. §4: the `rig-agent` pause question is answered **yes**; the fallback is struck.
2. §33: migrator isolation is possible; SQL-file copying stays the default.
3. §37: pool sizes lowered for 2 vCPU (CPU pool 1, tokio workers 2); concurrency numbers in the Capacity mockup are illustrative.
4. §36: MCP choice waits for the `rmcp` and `rig-rmcp` licence check.

## Still open for the real spike (needs running code)

- Latency and overhead measurements against a live provider (§8): time to first token, warm connection, cache hit effect.
- `answer_all` with parallel tool calls and cancellation.
- Whether partial tool-call arguments stream.
- `schemars` export and a generated TypeScript type for one event.
- pgvector index versus exact re-rank on the real corpus (§8).
- Memory per run in 256 MB with 8, 16 and 32 concurrent runs (B15).
