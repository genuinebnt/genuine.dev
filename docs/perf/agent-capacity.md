# B12, B14, B15: what the assistant's load does to the server

Plan §37 (design), §37.6 (the benchmarks), §57 (method). Measured 2026-12-21.

**Machine:** sandbox container, 4 vCPU shared with other builds (load average 2 to 4 during the runs), release-like `bench` profile, a tokio runtime with **2 workers** as on the production VM. Read the figures as orders of magnitude and ratios, not as CI baselines (§57.2: no baseline file or compare script exists yet).

**How to run:** `cargo bench -p agent-runtime --bench capacity` (about 15 seconds). The program exits 1 when a gate is passed, so it can be a CI step once baselines exist.

## B12: does the owner's question start while background work is waiting

The owner's hub as the app builds it: 4 slots, caps per class (interactive 4, edit 3, check 2, background 1), one slot kept for interactive. 32 background launches are attempted, then 20 interactive launches one after another against a fake model that answers in 5 ms.

| | Before (one cap of 4 for everything) | After |
|---|---|---|
| Background launches admitted of 32 | 4 (all four slots) | 1 |
| Interactive launches refused of 20 | **20** (the four slots were held by background runs) | **0** |
| Interactive start delay p99, launch to the model request leaving | not measured | 0.08 to 0.14 ms (budget 50 ms); one noisy run 1.7 ms |

The start delay here is the hub's own time with a scripted gate. The real gate asks the database (switch, monthly cap, quota) before each call, so the figure on the Capacity page, which measures the real thing, is the one to read in production.

## B14: do the async workers stall

`StallMonitor` sleeps 10 ms at a time and records how late it wakes (minus tokio's 1 ms timer granularity). Under 32 runs streaming 2,000 frames each at once on 2 workers: **0.19 to 0.59 ms** worst wake-up, against 0.26 to 0.37 ms with nothing running, limit 1 ms. The figure is the best of five trials, because this box is shared and one trial's worst case can be another build; work of ours that stalled a worker would show in every trial. Unit tests: 60 ms of blocking work on a worker reads as a stall of at least 40 ms; the same work on the blocking pool leaves it under 15 ms.

The first version of the bench had the fake model write 2,000 frames in one poll, which read as a 1.6 to 3 ms stall. A real provider's chunks arrive over the network, so the fake now yields every 20 chunks; that was a fault of the bench, not of the hub.

## B15: resident memory

Each run streams 2,000 frames of 200 bytes (about 0.59 MB of frames, far more than a real answer).

| Concurrent runs | Before: resident growth | After, 64 MB budget (the owner's): resident growth, counted by the hub | After, 8 MB budget: admitted, resident growth |
|---|---|---|---|
| 8 | +5.4 MB, all admitted | +4.7 MB, counted 4.5 MB | 8, +4.5 MB |
| 16 | +9.6 MB, all admitted | +9.5 MB, counted 9.0 MB | 16, +9.4 MB |
| 32 | +18.8 MB, all admitted | +18.8 MB, counted 18.0 MB | **16 admitted, 16 refused**, +9.3 MB |

The hub's own count is within 5 percent of the resident growth, so the accounting can be trusted as the number the Capacity page shows. The first version of the budget only looked at frames already counted, so a burst of launches all saw an empty hub and together grew to 17.5 MB under an 8 MB budget (30 of 32 admitted); a live run is now counted at no less than 512 KB (the room a run usually needs), which holds the burst to the budget.

## A long session inside the 256 MB limit

Measured 2026-12-23: the release build in a memory cgroup of 256 MB on two CPUs, as in production, with the writing checker's process in the same cgroup. One conversation about one long draft, seven tool calls a question, a scripted model; then four conversations at once; then 150 s of quiet. Articles, the article list and search are read all the while. "Peak" includes the file cache.

| Allocator setting | Questions | Peak | At the end | Slowest page | Worst stall | Ended by the kernel |
|---|---|---|---|---|---|---|
| As it was | 84 | 256 MB | 126.9 MB | 47 ms | 31 ms | the checker, once |
| As it was | 42 | 254.4 MB | 89.9 MB | 37 ms | 25 ms | none |
| As it was | 42 | 256 MB | | | | **the server** |
| As it was, trimmed each minute | 42 | 256 MB | | | | **the server** |
| Two heaps, trimmed | 42 | 237.6 MB | 63.7 MB | 90 ms | 69 ms | none |
| Two heaps, trimmed, checker trims itself | 42, twice | 208.9 and 207.4 MB | 71.5 and 75.6 MB | 84 and 87 ms | 72 and 66 ms | none |
| The same, large buffers given straight back | 42, twice | 203.5 and 201.9 MB | 62.3 and 59.8 MB | 85 and 67 ms | 74 and 57 ms | none |
| **Eight heaps**, the rest the same (what the server does now) | 42, three times | 211.8, 215.5 and 210.5 MB | 55.8, 57.6 and 55.2 MB | 35, 40 and 38 ms | 27, 26 and 27 ms | none |
| **What the server does now** | 84 | 227.3 MB | 55.4 MB | 38 ms | 19 ms | none |

Every question of every session that was not ended got its answer. The middle page took 9 to 12 ms and the 99th percentile 25 to 36 ms in all of them. The checker's process holds 120 MB of the peak while somebody writes and is gone two minutes later. `mimalloc` and `jemalloc`, preloaded in place of glibc's allocator, both took the server over the limit. Decision: ADR 2026-12-23-memory-goes-back.

Not covered: a real model (its answers are shorter than the scripted ones), and uploads during a session.

## Not measured, and why

- **B13** (SIMD against scalar re-rank and hashing): there is no in-memory re-rank or `blake3` consumer in the tree yet, so a benchmark would have nothing to gate.
- **B16** (tracing and group-commit overhead): there is no group commit, and per-stage spans are not built.
