## Background jobs: what runs on its own, and Run now

- **Analytics → Server → Background jobs** lists the server's jobs with how often each runs, when it last ran, how long it took, what came of it and when it runs next. One that failed is red and comes first; Run now is on the ones that are harmless twice in a row (link check, suggestions, backup, GitHub publish), and email links to the ones that failed.
- Every hand-written loop in the server became a job of `infra::jobs` (ADR 2026-12-22-background-jobs). A daily job now keeps its hour over a deploy instead of running again a minute after each start.
- Clearing old assistant data (journal, run logs, artifacts, memories, conversations, events) is one daily job instead of three; one part that fails no longer hides behind the others.
- The assistant can read the list (`ops.jobs`).
