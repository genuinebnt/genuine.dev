## Approving a changed MCP tool (A8)
- Settings > Packs and agents: a pinned tool whose schema the server changed lists with the new hash and an Approve button; the approval is kept in `connector_approvals` and covers only that hash.
- `agent-connect`: `changes`, `approve` and `restore_approvals`; refused tools now remember what the server offered. Tests cover approving, a stale hash, and approvals restored after a restart.
