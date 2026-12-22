# The assistant runs a draft's code by number and tries a fix before proposing it

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §31 asks for `run_code` with quotas, runner test modes, multi-file projects and a fix loop "with the runner as
verifier". The assistant could check a Rust snippet it typed (`code.rust_check`), but not the code a draft holds, so it fixed
code it had never seen run.

## Decision
- `code.list_blocks` numbers every code fence and `:::codebase` project of a saved document, runnable by readers or not
  (`render::code_entries`). `code.run_block` runs one, or a candidate in its place: `code` for a block, `files` for the
  project files that change. Nothing is saved; a passing candidate is proposed with a `docs` tool, whose card checks again.
- The runner has a third task, `test`: `rustc --test`, `unittest`, `node --test`. A block or project that holds tests must
  pass them as well as run cleanly twice. Shell and Go have no test mode and the runner refuses the task for them.
- `POST /api/admin/code/run` is the one path. It counts against the assistant's run (three candidates for a block, twelve
  starts in all) with the rate limiter, on top of the limits the editor's own tests have.
- A client may turn a card back: a decision with `findings` returns to the model as an invalid call and counts as one of the
  verifier's repair rounds, after which the model is told to stop. The dock uses it for a Mermaid diagram the page cannot read.

## Why
- The sandbox is the judge of the loop, so "it passes now" is never the model's own claim.
- By number, not by pasted code: the model cannot report on code that is not in the draft.
- Turning a card back closes the gap left by ADR 2026-12-22-proposals-are-checked-before-they-are-offered: only the browser
  can read Mermaid, and until now its verdict only held Accept back.
- Rejected: a separate loop on the server for the assistant. The run already is a loop, with a budget and a log.
- Not verified: the Docker path of the test task. The commands were run by hand with a local toolchain.
