## Back finds the reader's place after a link inside a sheet, and no longer leaves the site

- A link inside a sheet (contents to the series, the Graph's "Open") lost the place on the page it left, and the page it opened forgot its own on reload. The sheet's hold on scrolling outlived the navigation; `lib/layerHistory.ts` now lets go when a layer's entry is left behind as well as when it is popped.
- After the browser's Back, the reader's ← could leave the site: our `popstate` listener ran after Next had already shown the page, so the Back was counted as a new visit. Next now says how each route change started (`instrumentation-client.ts` to `lib/visitTrail.ts`), and scroll memory and the trail ask that one place. A page left at its top comes back at its top, and Back to an address with `#section` returns to where the reader had read on to.
- Turning the phone with search open keeps the cursor in the field, and closing it leaves no spare history entry: a layer that pops onto an entry with no layer steps over it, as the reader's Back already did.
- Listen's speed and skip buttons are as tall as the other tools' in the sheet (40px).
- Escape while the assistant is working stops the run and leaves its sheet open, wherever the focus is.
