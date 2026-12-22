## The assistant runs the code in a draft and tries its fix before proposing it (AGENT-PLAN §31 P4 and P6)
- New tools `code.list_blocks` and `code.run_block`: a code block or a whole code project of a saved document runs in the sandbox, and a corrected version (`code`, or the project `files` that change) is tried without saving anything. Limits: three versions of a block and twelve runs for one assistant run.
- The runner can run tests: Rust `--test`, Python `unittest`, `node:test`. "Test all blocks" and the fix loop now also run the tests a block or project holds, and a failing test is what the result shows.
- An assistant card with a Mermaid diagram the page cannot read goes back to the assistant with the parser's message, at most twice, where it used to wait with Accept held back.
- Rewrites (Shorten, Fix tone and the like) of runnable code run in the sandbox before they are shown; one that fails is corrected, or not shown.
- Not run: the Docker path of the new test task (no Docker here), and any live model.
