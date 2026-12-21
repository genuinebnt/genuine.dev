# Message parts carry their trust source

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
A6 (taint) knows only that a run has read outside text, as a flag on the tool outcome. The trace block must show which parts of a run came from whom. Both need the source per part, in the wire contract, so a client that is not Rust can read it.

## Decision
- `Provenance { System, Owner, Guest, Outside }` is an optional, skipped-when-absent field on `Part::Text` and `Part::ToolResult`. `None` means the model's own words or a pre-existing record.
- The runtime and the host set it where a part is made; nothing infers it later from role.
- Contract minor bump to 0.8.0.

## Why
The role alone cannot say it: a `user` message is the owner or a visitor, a `tool` message may or may not hold outside text. Putting the field on the part (not the message) keeps one tool message holding two parallel results correct. Rejected: a `Role` per audience (changes every provider adapter) and deriving it from the log's outcomes at read time (the part would not say it on the wire).
