# Tool servers and the credential broker

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
An outside tool server could only be reached by writing a contract into a folder on the server, naming its origin and its secret in the
environment and starting again. AGENT-PLAN §54 asks for mounting from the site with a pinned tool list and proposals from the
assistant, and §24 for a port that hands out credentials with a scope for each tool.

## Decision
- A server the owner connects is a row in `agent_servers`, and at load it becomes an ordinary contract with one connector
  (`infra::agent::servers`). It is checked, switched off, listed and undone like any other pack, and only the owner's audience has it.
- A tool is kept with the description and schema the owner read. Choosing sends back a hash of what was shown, and saving asks the
  server again, so what is kept is never something nobody read. The connector pins the schema as before.
- Each tool is used freely (T0) or asks first (T2). Whatever a server says is outside text, so the rule for a run that read outside
  text holds for it, and a server's own "read only" label is shown but decides nothing.
- `agent_connect::CredentialBroker` is asked for a credential at every call, with the domain, the connector and the tool that spends
  it. `HeldCredentials` answers a server's token only for that server and its chosen tools. A change of address drops the token.
- `Contracts` keeps the built-in, the folder's and the connected contracts apart. Mounting replaces only the last and leaves runs that
  are going with what they began with.
- The assistant has one tool, `servers.suggest`: it adds a row with no tools after the owner's yes. No tool reaches the routes that
  look at a server, choose its tools or take a token.

## Why
- One path for packs from a folder and servers from Settings means one set of checks. A second way to call tools would need its own.
- Taking every offered tool was rejected: a server can add one at any time, and its description is read by the model.
- Trusting a server's own "read only" label to decide what asks was rejected: the server writes that label.
- A suggestion with the tools already chosen was rejected: the one who suggests may have been told to by a page.

## Consequences
- Only public `https` addresses, checked again by what the name resolves to at every connection.
- Servers that sign in with OAuth are not covered; a token has to be pasted.
- A chosen tool costs its description and schema only in steps that have it open (`run.open_tools`).
