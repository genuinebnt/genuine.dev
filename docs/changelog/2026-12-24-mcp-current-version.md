## The site's MCP server speaks the current version

- **2026-07-28.** `POST /api/mcp` answers a request on its own, with no handshake: `server/discover`, version and client capabilities read from each request, headers checked against the body, results marked complete with how long they may be kept, and the new error codes (ADR 2026-12-24-mcp-current-version). Clients that shake hands (2025-11-25 and older) are answered as before.
- **A suggestion can be followed.** `propose_replace_text` answers with the suggestion's id and the new tool `proposal_state` says whether it is waiting, accepted, turned down or out of date, and why.
- **Pages of other sites are refused.** The endpoint checks `Origin`, as the specification asks.
