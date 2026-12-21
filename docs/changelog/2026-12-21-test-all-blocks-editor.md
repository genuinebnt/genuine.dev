## Test all blocks in the editor: results, Checks group, fix loop, report line (AGENT-PLAN P4 W4, ADR-200)
- Checks tab: a "Code blocks" group (also in the phone Checks sheet) with one row per runnable block, **Test all blocks** (two blocks at a time; the runner's 503 is the real limit), per-row Output / Show both (both runs of a flaky block), Go to and **Fix**; off with the reason when the site has no sandbox, and an empty note when no block is marked "Readers can run it".
- The line under each tested block in the document (`CodeResults` extension), kept by the code it ran, so an edited block loses it and a moved one keeps it.
- Fix card: up to three rounds, each a server round (ADR-200); a passing candidate is shown as a line diff and applied on Accept as one undo step (then re-tested); three failed rounds show the closest attempt with its last error and apply nothing.
- Tools: "Test all blocks" (Code group, needs no model; `tools.json` regenerated). Review report and publish dialog: one "Code: 2 of 4 blocks pass" line (area `code`) when a block fails or flakes.
- WASM `render` output gains `runnable` (the server's numbering of blocks and projects) so the editor lines its blocks up with the server's numbers.
- Checked in a browser against a stand-in runner that speaks the runner's protocol but runs the code with local interpreters; **no Docker sandbox ran** (owner TODO).
