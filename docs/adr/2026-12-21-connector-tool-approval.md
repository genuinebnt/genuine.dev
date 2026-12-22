# The owner can approve the schema an MCP server changed a pinned tool to

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
A contract pins each MCP tool by the hash of its input schema (ADR 121). When the server offers another schema the tool stays off "until the pin in the contract is updated", which is a code change. Plan §36 rule 4 and §58.3 say the owner approves the new hash.

## Decision
- The connector keeps the hash the server offers for each refused tool. `Connectors::approve(domain, connector, tool, hash)` accepts the approval only when that hash is exactly what the last connection saw, so a screen that is out of date cannot bless a schema nobody looked at. It takes effect at once.
- Approvals are rows in `connector_approvals` (one per tool, the hash approved) and are given back to the connectors at start-up. An approval covers one hash: if the server changes the schema again the tool is refused again. The contract's own pin is not edited.
- Only a pinned tool can be approved; a tool the server offers that no pin names still does not exist. The route is `POST /admin/agent/connectors/approve` in its own module under a const path, for the owner only; the assistant has no tool for it, because a server must not be able to widen its own reach through the assistant.
- Settings → Packs and agents shows each changed tool with the short hash and an Approve button behind a confirm dialog.

## Why
Editing a contract to move a pin is a deploy; an owner who has read the server's new description should be able to say yes without one. Binding the approval to the observed hash keeps the pin's meaning: the owner approves bytes, not a name.
