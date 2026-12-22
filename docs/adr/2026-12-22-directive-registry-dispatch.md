# The renderer and the editor codec read the directive registry

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: the sentence of ADR 210 that keeps the renderer's `match name`

## Context
The catalogue described every directive, but the renderer still chose the drawing function with its own `match`, and a test read
`html.rs` as text to keep the two in step. `:::codebase` was rendered through a special case outside both, so it had no entry:
the assistant was never told about it, and the fallback audit reported it as unknown.

## Decision
A `DirectiveSpec` also holds the function that draws it, how the editor holds it (`EditorForm`) and the picture it carries
(`Drawing`). The renderer draws a block by looking its name up; the editor codec and the accessibility audit read the same entry.
`:::codebase` has an entry.

## Why
A directive that exists only as an entry cannot be rendered without being described, so no test has to read source text.
The function pointer costs nothing: each drawing function already takes the block and keeps its own parsing.
Rejected: a second table of name to function (two places again), and a trait object per directive (no second user).
