# A toy runs in a sealed frame, on a page of its own that holds nothing

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
Some ideas only show themselves when the reader acts: two workers taking jobs, a cache that evicts. AGENT-PLAN §34 W12 keeps a free-form widget (HTML, CSS and JavaScript the assistant writes for one post) for last, with a decision of its own, because it is the only block that brings new code into a page. The owner approved the drawing of it (`redesign/DrawingAndMedia.html` section 6).

The page's policy refuses inline scripts (ADR 2026-12-22-content-policy-by-nonce), and the renderer lets no script or frame through (ADR 2026-12-22-pages-hold-only-known-tags). Both have to stay as they are.

## Decision
- **`:::toy "Title"`** holds a sentence or two and one ```html fence. The renderer carries the fence as the text of one attribute (`data-toy`). No tag of it is ever part of the page.
- **`/sealed`** (`app/sealed`, `lib/toy/sealed.ts`) is a page with a few lines of script and nothing else. The post frames it with `sandbox="allow-scripts"`, hands it the toy by `postMessage`, and it writes the toy into itself. The page is served with its own policy: `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'`. So a toy has an origin that is nobody's: no cookies, no storage, no way to the post around it or to the API, and no request to anywhere. That holds whatever the toy is, also when somebody opens the address by itself.
- **What the post believes of a toy** is one number, its height, and that is limited. Words it sends are only ever shown as text, in the owner's card.
- **Six checks before the owner is asked** (`lib/toy/trial.ts`): it opens without an error, fits 320 px, works with the keyboard, is still when animation is off, asks the internet for nothing, and weighs at most 60 KB. The toy is opened out of sight in the same sealed frame and its controls are used. One that fails goes back to the assistant with the reason (`useBrowserChecks`), as a diagram Mermaid cannot read already does, and Accept stays held. What reading it can tell (a load, `fetch`, storage, the size) is refused by the server before that (`render::toy::problems`).
- The owner uses the toy on the card before they add it, and reads how it is written there ("What it is written as").
- A feed, a book, paper and a reader without scripts get the title and the words before the fence.

## Why
- `srcdoc`, which AGENT-COMPANION §4 named, inherits the policy of the page around it, so its scripts would need `'unsafe-inline'` on every post. A page of its own needs nothing loosened.
- The checks run in the browser and not in the runner: what they ask (does it fit, can the keyboard reach it, does it move) only a browser can answer, and the browser that asks is the one whose owner decides. The runner has no browser and stays as it is.
- One page that is handed its toy, and not one address for each toy: a toy in a draft, in a card or in a preview is stored nowhere, and works the same.
- Rejected: letting the page's own renderer run it with a cleaned script (no cleaner makes a script safe), and a second domain for the frames (the sandbox already gives an origin of its own; a domain is one more thing to run).

## Consequences
- `proxy.ts` leaves `/sealed` out, because a second policy beside its own would refuse the toy.
- A frame may share its thread with the page around it, so a toy with a loop that never ends would freeze both. While the owner tries one (the trial, the card, the editor's preview), every `while` and `for` in its scripts and handlers asks first whether the task has run for more than a second and a half, and stops with "a loop in it has no end" (`lib/toy/loops.ts`; acorn finds the loops and is loaded only there). A published toy runs exactly as it is written: it has passed the trial, and one the owner typed in by hand was drawn by the editor first.
- The trial is honest work against mistakes, not against malice: a toy could behave while it is tried. What protects the reader is the policy, which does not depend on the trial.
- The site's fonts are not in the frame, so a toy is set in the device's own.
