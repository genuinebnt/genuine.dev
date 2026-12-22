## Save an answer as a test

- An answer can be saved as a test. Settings, AI plays every saved run again under today's rules, with the recorded answers of the model and the tools, and says which ones go another way and at which call. No model is called and nothing is changed (`infra/agent/replay.rs`, `infra/agent/run_tests.rs`, migration `20261222210532_agent_run_tests`).
- Keeping a drafted test case saves its run as a test, which passes once the run no longer ends that way; dismissing it takes the test away. Until now a kept case was only a line in a list.
- Eight recorded runs of the assistant are played in CI through the real contracts and policy: Edit, Ask and Auto mode, a run that read outside text, a refused argument, failing tools and the step limit (`tests/assistant_replays.rs`).
- Fixed: once a run that a test case points at was a year old, the nightly clean-up of old runs would have failed and removed none of them. Those runs are now kept with their case.
- Saved tests are part of the export of the assistant's data.
- Settings: a link to a panel (`#quality`, `#failed-emails`) opens the page at that panel, also when it loads late. A right column taller than the window now scrolls with the page; its last cards could only be reached at the very end.
