# A tool result over its cap is stored as an artifact and read back in pieces

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
A result bigger than its tool's `output_cap_bytes` was refused (`a_result_over_the_tools_size_cap_is_refused_not_truncated`), so
the model learned the answer existed and could not have it. AGENT-PLAN §11 and §12 ask for a handle and a preview instead.

## Decision
Table `agent_artifacts` (migration `20261221115139_agent_artifacts`) holds the text a tool returned, tagged with the run that made
it. `agent_runtime::offload::offloading` wraps a roster's tools: a result over the cap (and under 1 MiB) is stored through the
`ArtifactStore` port and the model gets `{artifact, kind, size, preview_head, preview_tail, note}`, which fits the cap. The tool
`artifacts.read` (contract `artifacts`, both audiences, T0 read) reads a range of characters or lists lines that contain a query;
a handle opens only for its own run. Where the stub cannot fit the cap, or the result is over 1 MiB, the old refusal stands. The
daily retention job deletes artifacts older than 30 days unless their run is still going.

## Why
The wrapper sits around tools, not inside the driver, so the driver, the reducer and every host that does not offload stay as they
were, and the run's log holds only the small stub, so replay never needs the artifact. Rejected: truncating (silent loss), storing
in the run log (bloats every replay), a per-run in-memory map (lost on restart, and a resumed run could not read what it had).
