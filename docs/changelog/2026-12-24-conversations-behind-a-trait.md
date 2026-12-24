## The assistant's conversations sit behind an interface

- **`agent_ports::stores::ConversationStore` and `TurnSearch`**, with a version in memory (`agent-testkit`) and one in Postgres (`agent-store-postgres`). Both pass `conversation_store_conformance` and `turn_search_conformance`, and this app's own tables pass them too. Nothing the owner sees changes (ADR 2026-12-24-assistant-stores-behind-traits, plan §71.1).
- **`threads.rs`, `context.rs`, `turn_search.rs` and `thread_clear.rs` hold no conversation SQL any more.** What stands beside a conversation (files, changes, proposals and messages that wait) is still added by the app.
- **Clearing a conversation notes its memories before they move to the Trash**, so a stop in between leaves nothing there that Undo does not bring back.
- Still written straight in SQL: the queue, forks, export, backup and test cases. The check that forbids it comes with the last store.
