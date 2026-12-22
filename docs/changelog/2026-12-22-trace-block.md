## The :::trace block: a recorded assistant run inside a post
- New directive `:::trace <hash> "Caption"` (renderer 21, `since: 21`). It renders a figure with a note; the steps load from `GET /api/agent/snapshots/{hash}` when the block scrolls near the screen, so a post without one pays nothing. A hash that is not 64 hex characters renders nothing and says why.
- The reader gets a step scrubber (◀ ▶, slider, keyboard), a "Colour by source" view that also names each source in words (you, the model, outside text), a deep link per step (`#trace-<hash8>-<n>`) and each model step's tokens and cost. Everything the run says goes in as text, never markup; nothing runs again.
- Board A13 (`docs/redesign/AgentTrace.dc.html`) was drawn first. `trace` added to `DOCUMENT-GRAMMAR.md`; the generated editor catalogue was regenerated.
- AGENT-PLAN H8 ticked (the view reads the exported per-step source), H7 ticked with the export button.
- "Export for a post" on a finished assistant answer (page and floating pane): makes the scrubbed copy and shows the `:::trace <hash> "<question>"` lines with a Copy button. AGENT-PLAN H7 ticked.
