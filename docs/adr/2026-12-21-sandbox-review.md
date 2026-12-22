# A sandboxed tool is reviewed on Library → Extend from what the contract and the module say

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Board A8 draws a rung 9 review: the tool's source, its capabilities, its limits and its passing tests, then "Turn on, as an admin". ADR 2026-12-21-wasm-tools left the screen open. A module reaches the app as a binary file beside a contract, and nothing stores its source or its tests.

## Decision
- The packs catalogue (`GET /admin/agent/packs`) gives each `wasm` tool a `sandbox` row: the module path, size and pinned SHA-256, the host functions the contract allows (name, verb, path), the module's own imports and exports read by `agent_wasm::describe` (parsed, never instantiated), and the limits with defaults filled in.
- Library → Extend lists them under rung 9: capabilities next to limits, whether the file reads as WebAssembly, whether it imports anything the contract did not allow, and the pin. The switch stays in Settings → Packs and agents; the screen links to it.
- The board's source listing and passing tests are not shown, and the screen says why instead of showing a made-up pass. They need the authoring toolchain, which does not exist.

## Why
What can be shown honestly today is what the contract allows and what the module declares about itself, and that is the part that decides whether a yes is safe. A disassembly would be unreadable for a reviewer who cannot compare it to source.
