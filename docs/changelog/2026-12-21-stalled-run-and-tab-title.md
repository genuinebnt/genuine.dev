## The assistant says when a run is stalled, and the tab shows what it is doing
- A run that sends nothing for 30 s now reads "Stalled · No progress for N s" and its bar stops, instead of claiming to work (board "Alive, never stuck"). A run waiting for the owner or paused is not counted as stalled (`lib/agent/stall.ts`).
- The browser tab prefixes its title with Working, Stalled or Needs you while a run goes. The timer and the assistant now share one title keeper with a named layer each, because two keepers would each read the other's prefix as the page's title.
