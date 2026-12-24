## Tool servers from Settings

- Settings → Packs and agents, "Outside servers": connect a tool server (MCP) by its address and, if it asks for one, a token. The site asks it what it offers, and the assistant gets only the tools you choose, each one to use freely or to ask you first. Every tool starts off (AGENT-PLAN §54).
- Until now a server could only be reached through a pack in a folder on the machine.
- What is saved is exactly what you read. If the server changes a tool afterwards, that tool stays off until you look at it again.
- The assistant can suggest a server it came across (`servers.suggest`). With your yes it goes on the list and nothing more: nothing is connected to until you choose its tools. Undo takes it off the list.
- A server's token is stored sealed, is opened for one call at a time, goes only to that address and only for the tools you chose, and is masked wherever it could be written down (AGENT-PLAN §24, `CredentialBroker`).
