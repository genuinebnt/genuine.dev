## One way to wait for a quiet browser
- Diagrams, the search palette and the speed recorder each waited for `requestIdleCallback` in their own way, and WebKit can lose its `timeout` (bug 320787). `lib/whenIdle.ts` does it once, with a limit of our own.
