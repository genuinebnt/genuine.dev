## The assistant's proposals sit behind an interface

- **`agent_ports::stores::ProposalStore`**, with a version in memory (`agent-testkit`) and one in Postgres (`agent-store-postgres`), both held to `proposal_store_conformance`; this app's own table passes it too. Nothing the owner sees changes (ADR 2026-12-24-assistant-stores-behind-traits, plan §71.1).
- **`Stores`** (`infra/agent/stores.rs`) picks which version the app uses. The inbox, routines, the MCP server, publishing's link suggestions, the glossary reader and what a follow-up question is shown all go through it.
- **`agent_proposals.target`** says what a proposal changes in a word that fits any app. `slug` stays and is kept the same.
