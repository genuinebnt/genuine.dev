## Numbered agent invariants, each tied to a test CI checks
- `docs/AGENT-INVARIANTS.md` lists 32 promises the agent harness keeps (replay, tool policy, limits, secrets, stop and pause), each citing the test that proves it (plan §59 R9).
- `scripts/check-agent-invariants.py` runs in CI and fails when a cited test no longer exists, an id repeats, or a row cites nothing.
