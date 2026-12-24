## Tests that run side by side, and a weekly look at the assistant's crates
- **Server tests run with `cargo-nextest` in CI:** suites run beside each other instead of one after another (3,374 tests in 145 s
  instead of 226 s on four cores). Examples in doc comments keep their own step. Drills that count databases run one at a time
  (`backend/.config/nextest.toml`).
- **Weekly report on the agent crates (§59):** `cargo-mutants` makes small deliberate mistakes in `agent-core` and lists those no
  test notices; `cargo-semver-checks` lists what an app using the crates would have to change since last week. It is in the
  summary of Monday's run and blocks nothing.
- **Tests the first report asked for:** a message counts as outside text when any part of it is; every argument type takes its own
  values only; the ends of a number range; the longest role name; a run held by the budget is not ended by the clock; the text a
  call is recognised by.
