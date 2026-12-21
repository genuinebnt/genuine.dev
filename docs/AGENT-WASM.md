# Sandboxed WebAssembly tools (AGENT-PLAN §58 rung 9, §66)

A tool the assistant may have written, run as a WebAssembly module in the **runner service**, with no way out. Built 2026-12-21
(ADR-200). Crate `agent-wasm` (sandbox adapter), contract part `modules` and binding `wasm` in `agent-domain` (format 1.3), route
`/wasm/call` and `/wasm/verify` in `genuine-runner`.

## What a module is

Pure computation: JSON in, JSON out. No network, no files, no clock, nothing to start. The interpreter is `wasmi` (a pure Rust
interpreter, so fuel is exact and the same on every machine).

| Held by | How |
|---|---|
| CPU | **Fuel**: every instruction costs; the contract's `limits.fuel` ends any loop. Out of fuel is a timeout to the model. |
| Memory | `limits.memory_kib` for the one linear memory, at start and when it grows; growing past it traps (it does not answer -1 and carry on). One memory, one table of at most 10 000 entries, one instance. |
| Size | The sandbox refuses a module over 1 MiB; `input_bytes` and `output_bytes` cap what goes in and comes out. |
| Imports | Only `host.log` and only if the contract lists the capability `log` and the host granted it. Any other import (`env.fetch`, `wasi_*`) stops the module **before its first instruction**. |
| Start code | A `start` function is refused: the module's own entry is the only code that runs. |
| Which bytes | The contract pins the SHA-256 of the module. The store reads `<sha256>.wasm` and refuses a file whose bytes hash otherwise, and a "hash" that is not 64 hex digits (no path can be built from it). |
| Who | The host grants modules to the `admin` audience only (`HostBindings.wasm.audiences`). A visitor's run has no such tool, and the API refuses a wasm request made for any other audience. |
| Effect | A `wasm` tool must have effect `read`: a module cannot store a proposal or reach outside, so a stronger class would claim a power it lacks. |
| Where | The runner service runs it. The API never links `wasmi` (`cargo tree -p genuine-dev` shows no `wasmi`); it posts `{call, input}` to the runner with the runner's bearer token. The runner clamps limits to its own ceiling whatever it is sent, and turns calls away (503) when its slots are taken. |

## The calling convention (any language that targets wasm32)

```
(memory (export "memory"))
(func (export "alloc") (param i32) (result i32))        ;; where the host may write that many input bytes
(func (export "run")   (param i32 i32) (result i64))    ;; (ptr, len) of the JSON arguments -> (answer_ptr << 32) | answer_len
```

The export name is the binding's `export` (default `run`). An answer outside the module's memory, longer than `output_bytes`, or
not JSON is refused with a sentence the model reads.

## The contract

```json
"modules": [{
  "name": "sum_numbers", "description": "Adds up the whole numbers in a list.",
  "sha256": "3cd9…", "audiences": ["admin"], "capabilities": [],
  "limits": { "fuel": 1000000, "memory_kib": 128, "input_bytes": 4096, "output_bytes": 256 },
  "tests": [{ "name": "adds a short list", "input": {"numbers": [3,4,5]}, "expect": {"sum": 12} }]
}],
"tools": [{ "name": "calc.sum_numbers", "effect": "read", "audiences": ["admin"], "bind": { "kind": "wasm", "module": "sum_numbers" }, … }]
```

Checked at load, every problem listed: unknown module, bad pin, audience not granted by the host, capability the host does not give
(or not for that audience), limits above the host's ceiling or zero, effect other than `read`, tool open to an audience the module
does not serve. A changed pin shows as a changed tool in a reload diff.

The host's grant (`host_bindings` in `infra/agent/domains.rs`): audiences `{admin}`, capability `log` for admin, ceiling fuel 50 M,
memory 8 MiB, input 256 KiB, output 64 KiB. The runner's own ceiling is fuel 200 M, 16 MiB, 1 MiB in, 256 KiB out.

## Installing a module (the admin's yes)

1. Put the reviewed `.wasm` in the runner's folder as `<sha256>.wasm` and set `RUNNER_WASM_DIR` (and optionally
   `RUNNER_WASM_CONCURRENT`, default 4) on the runner. Without `RUNNER_WASM_DIR` the runner has no `/wasm/*` routes and a call
   answers "no wasm tools installed".
2. Put the contract (with the pin and tests) in `AGENT_DOMAINS_DIR/<domain>/domain.json`; the host reads it at startup.
3. `POST /wasm/verify` with the module declaration runs its declared tests against the installed bytes; a module with no tests
   fails ("nothing unproven is offered"). `cargo test -p agent-wasm` does the same for the example.

## The example

`backend/crates/agent-wasm/examples/sum-numbers/`: `sum_numbers.wat` (source, hand-written and commented), the assembled
`<sha256>.wasm`, and `domain.json`. After editing the `.wat`: `cargo test -p agent-wasm --test assemble_example -- --ignored
--nocapture` rewrites the `.wasm` and prints the new hash for the contract.

## Gotchas

- Build `wasmi` with `portable-dispatch` (loop dispatch). Without it, a **debug** build recurses once per instruction and a 10 000
  fuel loop overflows the native stack.
- Never enable wasmi's `wat` feature: `Module::new` would then accept text, and the pinned bytes would not be what runs.
- Never call `Module::new_unchecked` (skips validation).

## Not built, and why

- **Authoring pipeline**: the assistant writing source, a fixed toolchain in the runner building it, the "source and capabilities"
  review screen (needs a board first) and storing modules in the database. Today an admin installs reviewed bytes by hand.
- **Host functions that read the app** (`read_post` through policy, ledger and tier checks): the runner cannot call back into the API
  with the run's token without a design decision on credentials. Only `log` exists; the allowlist mechanism is the part that is built.
- **`propose` effect for a module**: a module has no way to store a proposal; read only until a host function can carry one.
