# A sandboxed tool is a `wasm` binding, checked in `agent-domain` and run by `agent-wasm` on the wasmi interpreter

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Owner (2026-12-18): build rung 9 of the extension ladder early, off until the owner turns it on, admin only (AGENT-PLAN §58.4, §58.5).

## Decision
Owner (2026-12-18): build rung 9 of the extension ladder early, off until the owner turns it on, admin only (plan §58.4, §58.5). The contract (format 1.3) names the module file, its SHA-256, the host functions it may import (each a request to a host route, checked like an endpoint tool) and its limits; `agent-domain` stays pure and defines the port (`WasmRuntime`, `WasmProgram`, `HostFunctions`), the host supplies the engine and the audiences allowed to have a sandboxed tool, so a host that does not opt in refuses every `wasm` tool. The module is read once at load, hashed, compiled and checked (`prepare`); a change of file is a changed pin and the tool stays out. Runtime choice: **wasmi 2** (a pure-Rust interpreter) over wasmtime. A tool call is a short pure computation, so JIT speed buys nothing; an interpreter has no generated machine code to escape from, builds in seconds with no C or cranelift dependency, meters fuel exactly (the same count on every machine, so the fuel limit is part of the contract and a run is repeatable) and can resume after running out of fuel, which is how time is checked without signals. Rejected: wasmtime (large build, JIT surface, epoch interruption needs a second thread), WASI (it is the ambient authority we refuse: no clock, random, files or network exist for a module, so one input gives one output). Limits: fuel (default 20 M, at most 1 G), memory pages (default 16, at most 256), host calls (default 8, at most 64), wall clock = the tool's `timeout_ms`, answer = `output_cap_bytes` (cut and marked, not refused, so the model still gets the start). Each call runs in a fresh instance, so nothing carries between calls. The engine runs on the blocking pool, and its `auto-dispatch` feature is needed: wasmi 2's tail-call dispatch overflows the stack in unoptimised builds. Layering: `agent-wasm` is a `sandbox-adapter` in `scripts/check-agent-crates.py` (may use tokio, never a database, web framework, model SDK or HTTP client). Not built: the review screen, the authoring toolchain, the pre-offer sandbox trial.

## Why
Runtime choice and the rejected alternatives (wasmtime, WASI) are in the decision above.
