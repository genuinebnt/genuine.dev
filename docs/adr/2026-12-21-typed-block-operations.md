# Block operations are proposals worked out by pure domain code and addressed by quote

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §63 H5 asks for tools that change a draft by structure (wrap a block in a directive, change a directive's arguments, move a block, start a section) that return a W1 proposal and never write directly. §39 already rejected stable block ids in the Markdown, so a block must be addressed by text. `docs.replace_text` already has the whole pipeline: a quote-and-replacement edit, a preflight, an Allow card, a journal row and an Undo that reverses by the same quote.

## Decision
Each operation is a pure function in `domain/block_ops.rs` that turns the body, a quote from inside the target block and its arguments into one `Edit { quote, replacement }` covering a few whole blocks (at most the existing 4,000-character change cap). `infra/agent/blocks_pack.rs` wraps them as Propose tools that hand the edit to `docs_pack::plan_change` and the same card, and the journal note is written under `docs.replace_text` so Undo is `docs_pack::reverse` unchanged. A block is a run of lines between blank lines, except that a code fence and a `:::` directive stay one block across their blank lines. A quote that is missing, repeated or spans two blocks is refused with the reason. An edit that raises the directive-problem count from `render::lint` is refused before the owner sees it. `docs.outline` is a read tool over the same block scan.

## Why
- Reusing the replace-text path means no new accept route, journal shape or Undo, and a stale draft is refused the way it is today.
- Pure functions can be tested without a database; the codec round trip is tested against the editor's own parse and write.
- Rejected: a new write tool per operation with its own diff and journal tool name (four more routes in the Undo table for no new behaviour); stable ids (§39); a general "apply this tree edit" tool (the model would have to emit editor JSON).
- Not covered: table and list operations (§61 S6), which need the editor's node model and belong with W2.
