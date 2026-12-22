## Open pages show what the assistant changed, without a reload

- A change, undo or redo by the assistant, and a proposal left or answered in the inbox, is announced on the admin WebSocket (Postgres triggers, `infra/live_changes.rs`), so the page you have open reads that data again. Scroll, filters and half-typed input stay; a settings form keeps the fields you edited and follows the rest.
- What changed is marked for a few seconds (`[data-changed]`). Public pages refresh for a signed-in owner.
- One list says what each tool writes (`lib/live/changes.ts`). A test fails when a new write tool has no line there, or a kind of data has no page reading it.
