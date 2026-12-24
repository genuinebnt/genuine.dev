# MCP requests stand on their own, and older clients and servers still get their handshake

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: the methods named in ADR 2026-12-21-mcp-server; its tokens, scopes and "only proposals" stand

## Context
MCP 2026-07-28 drops `initialize` and sessions. A request carries its version and what its client can do, repeats its method and name in headers, and a result says whether it is complete and how long it may be kept. Our server spoke 2025-06-18 and older. A suggestion left through it could not be followed: the client was never told what became of it.

## Decision
`infra/agent/mcp_wire.rs` decides which of two eras a request belongs to and holds everything they differ in: versions, headers, error codes and what a result carries. `mcp_server.rs` answers the methods and does not know the era beyond passing it on. A request that names a version in `_meta` or in a header that only the current version has is answered as 2026-07-28; anything else had a handshake and is answered as before. The endpoint refuses a browser page of another site (`Origin`). The tool `proposal_state` says how a suggestion stands, for suggestions that came through MCP and no others.

The client (`agent-connect`) asks a server with `server/discover` once, when it connects. Every server of the current version answers that, so any other answer means an older one, which gets `initialize`; a refused key (401, 403) is said at once. `mcp/wire.rs` holds what the two eras differ in. A result that is not complete is a refusal: there is nobody at the other end of a tool call to ask, and half an answer must not read as a whole one. When a server says that the version or the headers no longer fit, the client connects again once, which compares every pinned schema again before anything is called.

## Why
- The era is read once, at the edge, so a third version changes one file.
- Lists and prompts may be kept five minutes; documents are not, since the owner edits them. The tool list is private because it depends on the token.
- A suggestion of a routine or of a chat reads as "no such suggestion", so a token cannot look around the inbox.
- An older server is offered 2025-06-18, not 2025-11-25: that one may end an answer early and expect to be asked for the rest, which this client does not do.
- A tool that marks an argument no header can carry is left out, as the specification asks.
- Rejected: trying a call first and reading its failure (a write could have happened); dropping the older versions (Claude Desktop through `mcp-remote` still shakes hands); `subscriptions/listen` (nothing here changes while a client watches, and it is optional).
