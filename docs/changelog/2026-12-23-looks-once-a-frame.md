## Less work when a page opens
- What watches for moving parts (`lib/loops.ts`) looked through every animation of the page each time one started, and Articles starts hundreds. It looks once a frame now: after a press the browser is busy for 390 ms where it was 800.
- Blocks that rise in when scrolled to are all measured before the first is held back, and once a frame, not after every change to the page.
