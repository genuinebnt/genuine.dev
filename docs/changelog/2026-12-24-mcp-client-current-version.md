## Outside tool servers are spoken to in the current MCP version

- **`agent-connect` asks each MCP server which version it speaks** and uses 2026-07-28 where it can; an older server still gets its handshake, now as 2025-06-18 (it was 2025-03-26) and with the agreed version in every request (plan §71.2, ADR 2026-12-24-mcp-current-version).
- **A server that asks something back is a clear refusal**, never a silent success: "the server asked for more before it would answer".
- **Arguments a tool wants repeated in headers are**, and a tool that marks one no header can carry is left out.
- **A server that was updated or changed a tool** while connected is connected to again once, with every pin compared again.
- Tried on five public servers (Microsoft Learn, DeepWiki, Cloudflare docs, Hugging Face, Context7): all five listed their tools in the current version, and Context7 answered a call.
