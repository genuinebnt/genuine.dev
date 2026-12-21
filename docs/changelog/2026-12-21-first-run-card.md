## "Set up the assistant" on the empty chat
- `GET /admin/agent/setup` (`infra/agent/first_run.rs`): whether the assistant can run (key, switch, cap), the owner's published posts, style-sheet size and proposed/approved notes. Each step is read from what exists, not from a "seen" flag, so a style sheet written in Memory shows as done here.
- `SetupCard` on the empty Assistant chat (board Agent.dc.html "First run"): Switch on, Your voice, Memories; each step links to the screen where its one action lives, nothing is spent from the card. "Skip for now" hides it (kept in the browser); it vanishes once every step is done.
- Not built: step 4 (sample-draft sandbox), step 5 (defaults picker) and the `is_demo` example rows. The card shows only what exists. Not run in a browser.
