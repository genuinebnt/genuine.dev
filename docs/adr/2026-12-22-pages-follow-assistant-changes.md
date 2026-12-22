# Open pages are told what the assistant changed and read it again

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The assistant works beside the page the owner has open. A series it made did not show on the series page until a reload,
and the same was true of every other page it can change.

## Decision
Every assistant change is a row of `action_journal`, so a trigger there, and one on `agent_proposals`, announces it with
`pg_notify`. The API listens on its own connection and forwards each notice on the admin WebSocket as
`changed {tool, kind, id}`, or `resync` when notices may have been missed. In the browser, `lib/live/changes.ts` maps each
tool to the kinds of data it writes, and a page that shows a kind reads it again (`useSiteChanges`). Nothing reloads the
document: React state is replaced in place, forms keep the fields the owner edited, and an open draft goes through the
existing saved-elsewhere check. Server-rendered public pages use `router.refresh()`.

## Why
- The journal is written by every write tool, including ones added later, by routines and by outside clients, so no call
  site has to remember to announce. A trigger also waits for the commit, so a page that reads at once sees the change.
- Rejected: emitting from the chat stream in the browser. It misses routines, MCP clients, other tabs and other devices.
- Rejected: polling each page. It is slow to show the change and costs requests when nothing happens.
- Rejected: sending the changed data in the notice. Each page already knows how to read what it shows.
