## Undo without a popup
- Undoing or redoing one change of the assistant no longer raises a "Change undone" toast. It stayed until it was closed, covered the message box on a phone and stacked with every press, and only repeated what the list says in place ("undone", struck through, with Redo). The change is still said aloud to a screen reader (`Changes.tsx`).
- Closing a card of the assistant raises "Closed · Undo" only when the card leaves nothing behind. One that stays as a line is opened again from that line (`Closable.tsx`, `lib/agent/closed.ts`).
- Removed with it: `lib/agent/notify.ts` and the two messages of the catalogue it showed.
- The layout checks wait up to 40 s for a panel to open, not 15 s. On a busy CI machine the search page opened later than that and failed pull requests that had not touched it (`parity/review/site.mjs`).
