## The assistant's memory sits behind an interface

- **`agent_ports::stores::MemoryStore` and `MemorySearch`**, with a version in memory (`agent-testkit`) and one in Postgres (`agent-store-postgres`). Both pass `memory_store_conformance` and `memory_search_conformance`, and this app's own tables pass them too. Nothing the owner sees changes (ADR 2026-12-24-assistant-stores-behind-traits, plan §71.1).
- **A change to a memory still carries its row in the action journal**, in one transaction: the store takes a record with the change and gives it to a writer the app chose, so the store knows nothing of journals and Undo still finds every change.
- **`memory.rs`, its clean-up, wording, export and suggestions, the first-run card and clearing a conversation hold no memory SQL any more.**
- **Recalling and noting which question it was for are one step**, so a memory's count and its list of questions cannot come apart.
