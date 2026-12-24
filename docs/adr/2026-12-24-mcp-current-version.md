# The MCP server answers each request on its own, and keeps the handshake for older clients

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: the methods named in ADR 2026-12-21-mcp-server; its tokens, scopes and "only proposals" stand

## Context
MCP 2026-07-28 drops `initialize` and sessions. A request carries its version and what its client can do, repeats its method and name in headers, and a result says whether it is complete and how long it may be kept. Our server spoke 2025-06-18 and older. A suggestion left through it could not be followed: the client was never told what became of it.

## Decision
`infra/agent/mcp_wire.rs` decides which of two eras a request belongs to and holds everything they differ in: versions, headers, error codes and what a result carries. `mcp_server.rs` answers the methods and does not know the era beyond passing it on. A request that names a version in `_meta` or in a header that only the current version has is answered as 2026-07-28; anything else had a handshake and is answered as before. The endpoint refuses a browser page of another site (`Origin`). The tool `proposal_state` says how a suggestion stands, for suggestions that came through MCP and no others.

## Why
- The era is read once, at the edge, so a third version changes one file.
- Lists and prompts may be kept five minutes; documents are not, since the owner edits them. The tool list is private because it depends on the token.
- A suggestion of a routine or of a chat reads as "no such suggestion", so a token cannot look around the inbox.
- Rejected: dropping the older versions (Claude Desktop through `mcp-remote` still shakes hands); `subscriptions/listen` (nothing here changes while a client watches, and it is optional).
