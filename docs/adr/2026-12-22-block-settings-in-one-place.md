# A block's settings come from the catalogue, and a chart's numbers are a table

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A `:::` block's settings sit on its opening line (`:::chart "p99 latency" ms lower`). The Block tab showed the whole source in a
small box instead, so changing a unit or a bar's number meant knowing how the block is written. A phone had no Block tab at all.

## Decision
- `BlockSettings` draws one field per argument the catalogue lists for the block (`lib/editor/blockSettings.ts`): words, a
  choice, a switch. A new block gets its settings with nothing added in the editor.
- A change rewrites the opening line only. What no argument accounts for on that line is kept.
- A chart's numbers are a table to type in (`ChartNumbers`, `lib/editor/chartNumbers.ts`). What is not a number is marked and
  never written, so the chart stays drawn while it is being changed. A new row or column starts at zero for the same reason.
- The Block tab and a phone's sheet (`BlockSheet`, on the shared `Sheet`) show the same component.
- The source box is gone from the tab. "Open the code window" is there instead (ADR 2026-12-22-code-window).

## Why
- Rejected: a form written by hand for each block. Fifteen blocks have settings and the catalogue already describes them.
- Rejected: writing through the renderer's `block_markdown`. It refuses a block with a required setting still empty, which is
  how a field looks halfway through a change.
