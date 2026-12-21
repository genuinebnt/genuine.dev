# Sandboxed wasm tools stay in the API process; the runner alternative is dropped

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Owner (2026-12-21): "if the runner is faster in wasm without duplication then yes, else in the API". Two builds of rung 9 existed:
#498 (merged), where the `wasmi` sandbox of `agent-wasm` runs inside the API process, and the branch
`claude/lane-p-wasm-runner-alt`, where the same engine runs in the `genuine-runner` service and the API posts each call to it over
HTTP. Both were measured and counted on 2026-12-21.

## Decision
The sandbox stays in the API (#498 as merged). The alt branch is dropped and never merged (the session could not delete the remote branch; `git push origin --delete claude/lane-p-wasm-runner-alt` removes it). Both questions the owner set came out against the runner.

**Speed** (release build, 4 cores, 3000 calls of the echo module with a 40-byte argument; the engine and the module are the same in both, so the whole difference is the hop; `docker` networking would add to the runner's side):

| Path | mean | p50 | p99 |
|---|---|---|---|
| In the API: one tool call, fresh instance | 34.9 µs | 32.6 µs | 87.6 µs |
| Runner hop, loopback HTTP + JSON, keep-alive, an echo with no work (the cheapest the hop can be) | 105.1 µs | 95.4 µs | 266.7 µs |
| Runner hop, a new connection each call | 452.2 µs | 396.8 µs | 1740.7 µs |

The runner path is the compute (about 35 µs) plus the hop (at least 105 µs): about four times slower per call, and every
host import a module makes would be another hop back to the API. Either is small beside a model call that takes seconds, so speed
alone would not decide; but the rule asked for "faster", and it is not.

**Duplication** (production lines, tests and docs left out): #498 is one crate of 474 lines. The alt is 534 lines in `agent-wasm`
(the same sandbox, 295 of them, plus a store and a dispatch layer), 308 in the runner, 60 in the API's runner client, about 65 of
host wiring and the runner's startup and compose changes: roughly 1000, of which about 530 exist only because of the hop. It states
several things twice: the limits ceiling (the API host's and the runner's own `CEILING`), the call envelope (written by the client,
read by the handler), the status numbering (mapped to HTTP in the runner and back in the client), the bearer check (copied from `/run`),
and the module bytes (the contract's folder for the API, `RUNNER_WASM_DIR` for the runner, which must be kept equal by hand).

## Why
The runner's one real advantage is isolation: a module can only be run by a separate process. The sandbox already gives that
against the module (no imports it was not granted, fuel, memory and time limits, a fresh instance per call, the engine on the
blocking pool), and a wasmi bug would be an escape either way. If that argument is made later (modules from people other than the
owner, or a heavy engine), the port `WasmRuntime` is the seam: a runner-backed adapter can implement it without touching a
contract. That is a new ADR with a new measurement, not a reason to carry a second copy now.
Rejected: keeping the alt branch "in case". It is a whole parallel implementation of the contract binding too, so it would go stale with every change to `agent-domain`.
