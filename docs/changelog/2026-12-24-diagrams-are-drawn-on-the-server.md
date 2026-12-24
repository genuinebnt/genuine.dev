## Diagrams are drawn on the server
- Mermaid diagrams arrive in the article as finished drawings in the page's colours. Until now each reader's browser loaded a drawing library for them, which never arrived on the owner's iPhone (ADR 2026-12-24-mermaid-drawn-on-the-server).
- A sequence diagram too wide for a phone has a layout of its own there, with its columns closer and long messages on several lines, as wide flowcharts already ran down.
- A diagram that cannot be drawn is reported on its line when the post is saved.
- Books and the assistant's look at a figure use the same drawings. The book's own Mermaid code, the print view's wait for charts and the temporary report about missing diagrams (`lib/chartWatch.ts`) are gone.
- The HTML sanitiser `ammonia` is on 4.2.7, which fixes a script injection through the `set` tag (RUSTSEC-2026-0716).
