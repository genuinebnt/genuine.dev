# The MCP server is one JSON-RPC endpoint with owner-made tokens, and it can only leave proposals

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §36 and P5 want chosen capabilities exposed to an outside client such as Claude Desktop, with tokens that are hashed, scoped, expiring and revocable (§24). The stored proposals of #589 already give an outside client somewhere to leave a change the owner answers later.

## Decision
`POST /api/mcp` speaks MCP's streamable HTTP as plain JSON-RPC 2.0 (initialize, ping, tools/list, tools/call; notifications answer 202; GET answers 405, as a server with no stream may). It is written by hand in `infra/agent/mcp_server.rs`, not with an MCP crate: four methods and three tools. The credential is a bearer token made in Settings → AI (`mcp_tokens`): shown once, kept as a SHA-256, a scope of `read` or `propose`, 1 to 365 days, revocable; a wrong, expired or revoked token all answer 401. Tools are `search_documents`, `read_document` and (propose scope only, and only listed for it) `propose_replace_text`, which stores a proposal with source `mcp` through the same check the owner's route uses. The server reads documents by the owner's own admin routes through the same dispatch the assistant's tools use, so it can see no more than the admin pages show, and it has no write verb at all.

## Why
- A suggestion that waits for the owner is the safest thing an outside client can do; the token can never edit.
- The protocol surface is small enough that a dependency would be heavier than the code, and an MCP crate would pull in a second async stack.
- Rejected: scopes that write (a leaked token must not be able to change a post); stdio (spawning processes from the web process, §36); OAuth (one owner, one bearer token is enough, and Claude Desktop reaches it through `mcp-remote`).
