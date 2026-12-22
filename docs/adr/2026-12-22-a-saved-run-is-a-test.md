# A run saved as a test keeps its own log and is played again when looked at

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context

The plan (§14) asks for recorded runs that catch a change in the loop, the policy, the contracts or the limits, in CI, and
for a button that saves one of the owner's own runs as such a test. A run's steps are deleted after 30 days, its row after a
year. The agent crates already hold a `Cassette` that turns a log into a model and tools that answer as they did then.

## Decision

- `infra/agent/replay.rs` plays a log through the real driver with the tools as they are declared today. The model's answers,
  the tools' results and the owner's answers are the recorded ones. The outcome is a `Course`: per call, whether the owner was
  asked and what became of it, and how the run ended.
- A saved test (`agent_run_tests`) copies the log and the course it had. It has no foreign key to the run, so it outlives it.
- Tests are played when the list in Settings, AI is opened. There is no stored verdict and no job.
- A run saved by hand passes while it goes as it did. One drafted from a repeated failure passes once it no longer ends that way.
- A run that already goes another way when it is saved is refused with the reason, and so is one the model provider ended.
- `agent-testkit` moves from the test dependencies of the main crate to its ordinary ones, for the cassette.
- `tests/assistant_replays.rs` holds the recorded cases that run in CI.

## Why

- Playing a log takes milliseconds and calls nothing, so a stored verdict would only be something that can be out of date.
- Comparing decisions, not text, is what an offline replay can honestly judge: the words come from the recording.
- What it cannot see: a different prompt or model. A live comparison was dropped by the owner on 2026-12-22.
