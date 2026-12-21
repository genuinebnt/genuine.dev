## MCP server
- Claude Desktop (or any MCP client) can now reach the site at `POST /api/mcp` with a bearer token: `search_documents`, `read_document` and, for a token that may suggest, `propose_replace_text`. A suggestion is stored as a proposal with source `mcp` and waits in the inbox ("left by an outside client"); the server never changes a document.
- Settings → AI → "Connect an outside client" makes, lists and revokes access tokens (`mcp_tokens`): shown once, kept as a SHA-256, read-only or read-and-suggest, 1 to 365 days (default 30). It copies the Claude Desktop setting (`mcp-remote` carries the header). Board A12 (`docs/redesign/AgentMcp.dc.html`).
- The proposal check moved to `proposals::leave_replace_text`, shared by the owner's route and the MCP tool, so both refuse a passage that is not in the document exactly once.
- Not built: MCP resources and prompts, mounting other servers as a pack, MCP tools for workflows (they wait for this server; none added yet).
