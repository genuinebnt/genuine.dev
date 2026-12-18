# B1: what the harness costs per step (reducer, policy, hooks)

Plan §8 (budget: at most 1 ms per step at p95, excluding IO) and §57 (method). Measured 2026-12-18.

**Machine:** sandbox container, 4 vCPU Intel Xeon @ 2.30 GHz, rustc 1.100.1, `cargo bench` (release-like `bench` profile), divan 0.1.21 with its allocation profiler. Shared hardware, so read these as orders of magnitude and ratios, not as CI gates (§57.2: a baseline file and a margin are not built yet).

**How to run:** `cargo bench -p agent-core --bench reducer` and `cargo bench -p agent-runtime --bench hooks`.

## Reducer and policy (`agent-core`)

| Benchmark | Median | Allocations per run of the benchmark |
|---|---|---|
| A typical run through the state machine (8 events: 3 model steps, 4 tool calls) | 4.4 to 4.6 µs | 111 (11.7 KB) |
| One model step asking for 3 tools at once (includes authorising each) | 2.2 to 2.6 µs | 58 (6.1 KB) |
| One policy decision (`Policy::authorize`) | about 18 ns | none |

About 0.55 µs per event, so the harness's own share of a step is roughly **2000 times** under the 1 ms budget. A model call is 100 ms to seconds, so the reducer is not where time goes and nothing here is worth optimising.

## Hooks (`agent-runtime`)

| Benchmark | Before | After | Allocations after |
|---|---|---|---|
| Scrubber and length limit on a clean ten-hit result (2 KB of text) | 5.3 µs | **1.2 µs** | none for the scrub check |
| Scrubber masking a secret in that result | 7.6 µs | 8.4 µs (inside the noise) | n/a |
| No hooks registered | 8 ns | 8 ns | none |

**The one change made.** The first version cloned every string to try each secret on it, 102 allocations for a result with no secret in it. The profile (allocation counts per iteration) named the clones, so the scrubber now looks first (`str::contains`, no allocation) and builds a masked copy only when something is found. The common case got 4.5 times faster; the rare case, which has to build the copy, did not change measurably. Kept because the clean case is the one every tool result takes.

## Not done

- A committed baseline JSON per benchmark and a CI regression gate (§57.2). Instruction-count tooling (`iai-callgrind`, Valgrind) is not installed here.
- B3 to B16: nothing else in §8 is built yet, so nothing else is measured. In particular there is no ledger or log-write benchmark and no end-to-end latency number; the live Gemini calls were not timed.
