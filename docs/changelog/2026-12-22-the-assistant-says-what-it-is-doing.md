## The assistant says what it is doing, and for how long
- The chat page, dock, phone sheet and editor AI tab draw a working run as one progress card: what it is doing in words (waiting for the model, the running tool with its note and count, the heading being written and the word count, waiting for your yes), the seconds, the steps already finished, and after 30 s one sentence on why the wait is long. Before, most of these showed "Thinking", dots or nothing.
- A slow model is no longer called stalled: a quiet run stream sends a blank line every 10 s (ADR 2026-12-22-a-quiet-run-still-says-it-is-there).
- One-shot AI actions (rewrite, AI cards, Start a post, continue writing) count the seconds while they wait, so a slow answer is not mistaken for a frozen screen.
- The card (`components/admin/assistant/Progress.tsx`) takes a plain `ProgressStatus` (`lib/agent/progress.ts`) with parts and sections, waits, pause and resume, so a long background job can use it too.
- The title lab no longer says titles "appear as they arrive"; they arrive together.
