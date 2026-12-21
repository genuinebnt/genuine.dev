# Making a block asks the model for arguments as data and the renderer writes the opening line

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
"Turn this into a callout (or tabs, cards, a matrix …)" asked the model for Markdown and relied on the backend's linter loop to catch a wrong tone, a made-up argument or an unclosed block. The registry already knows every directive's arguments (`block_schema`, ADR 210), so the model can be asked for data instead.

## Decision
For a content directive in the registry, the editor asks for `{args, body}` with the entry's own summary, syntax, argument list and example in the prompt, and `block_markdown` (also a WASM export) writes the block. Its refusals name the argument and the allowed values, and go back to the model twice at most. If the renderer never accepts, the previous free-form route answers, so no action gets worse. The check runs in the browser beside the other registry-driven pieces rather than in a new backend route.

## Why
An invalid argument cannot be produced by the model any more, and a refusal is exact enough to fix in one round. The registry stays the only place a directive's arguments are written down. Provider-level structured output would stop an invalid answer being written at all, but the compose route sends text and several providers lack it; checking after the answer gives the same guarantee for the document and costs at most one more call. Rejected: a second backend route for blocks (duplicating the compose route's context handling for what the browser can do with the same renderer).

Not done: provider structured output, and the assistant page's `propose_block` tool.
