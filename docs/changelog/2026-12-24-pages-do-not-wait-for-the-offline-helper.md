## Pages do not wait for the offline helper
- The service worker answers only for files it already keeps. The browser gets every other file itself, and the worker keeps a copy beside that. On the owner's iPhone the files of the diagram library were asked for and never came; the worker was the one party between the page and those files.
- Every build file has a new name (`outputHashSalt`). The diagram library had not changed since 20 December, so Cloudflare still served copies from before the brotli files: packed on the fly, without a length. They were the only files of the page like that, and the only ones the iPhone never got.
- A part of the page that does not come within 30 seconds counts as missing, so the diagram says so. It was up to 2 minutes.
- Diagrams, the search palette and the speed recorder each waited for `requestIdleCallback` in their own way, and WebKit can lose its `timeout` (bug 320787). `lib/whenIdle.ts` does it once, with a limit of our own.
- The temporary report about missing diagrams (`lib/chartWatch.ts`) names the files that did not come.
