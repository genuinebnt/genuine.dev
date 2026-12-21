# The host reloads the owner's extra packs while running, one swap for the contracts and the rosters built from them

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §66 asked for a reload without a restart. `agent-domain` already has the rules (`Domain::diff`, `check_replaces`, `DomainHandle`, ADR-117), but the host read its contracts once at boot and nothing changed them while it ran. Owner (2026-12-21): a Reload button in Packs and agents.

## Decision
`POST /admin/agent/packs/reload` reads the extra packs folder again and answers one outcome per pack: added, changed, same as before, removed, or kept as it was (refused). The built-in contracts never change. For a pack that is running, the new version is assembled beside the old and compared with `Domain::diff`; it replaces the old only if `check_replaces` allows it (same domain, higher version), it builds for both audiences with every other contract, and it brings no connector change. Otherwise the running version stays and the answer says why. A folder that no longer reads (a half-saved edit) keeps the running pack; a folder that is gone removes the pack for new runs.

What is swapped is one `Live` value (the accepted contracts, the visitors' roster built from them, the refused list and where each pack came from) behind `RwLock<Arc<Live>>`, and the helper starter gets the new visitors' roster. A run that began before holds what it began with. Two reloads never run at once.

A pack that adds or changes a connector is refused until the app restarts: connectors are registered once, with the owner's approvals and their state kept against them, and registering again would drop both.

## Why
The host builds a roster per audience from a list of contracts, so holding one `Domain` in a `DomainHandle` would not be what runs; the list and its rosters are what must change together, and one `Arc` swap does that. The rules still come from `agent-domain`, so a stale file never replaces a newer contract. Rejected: reloading the built-in contracts (they are the binary's, a new binary replaces them); a file watcher (the owner asked for a button, and a half-written file would be read); registering connectors again (loses approvals).
