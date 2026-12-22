# MCP resources and prompts

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The MCP server (ADR mcp-server) offered three tools. Clients such as Claude Desktop also let the owner attach a resource to a chat and pick a ready prompt, and the plan (§38) wants the insights readable from outside the app.

## Decision
The server also serves read-only resources (the insights and each document) and two prompts. Resources go through the same admin dispatch as the tools, so they see exactly what the owner's own admin API shows and nothing more. A prompt only writes the instruction; it grants nothing, and which tools a client may use is still the token's scope.

## Why
- Reading through the dispatch keeps one path to the data and one place that decides what the owner can see.
- Resource addresses are checked with the same segment rule as the tools, so `genuine://docs/../x` is "not found", never a path.
- Prompts differ by scope because a read token has no way to propose; telling it to use a tool it does not have would only produce errors.
- Rejected: a resource per document in the list (the list is capped at the 20 newest; the template covers the rest) and subscriptions (`resources/subscribe`), which need a push channel the plain-JSON endpoint does not have.
