# The accessibility pass runs in the owner's own browser

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §34 W21 asked for an axe pass over a rendered draft. It was drawn for a headless browser on the server (W20), which the owner dropped on 2026-12-22. The audit in the renderer reads the source, so a computed colour or the name a browser gives a control is out of its reach.

## Decision
"Read the page" in Checks loads the draft into `/draft-preview`, the site's own post page that the preview already uses, in a frame behind the editor, and that page runs `axe-core` (WCAG 2.2 A and AA) over the parts that come from the draft: at 390 and 1180 px, in light and in dark. `axe-core` is loaded only then, by the frame only. It reads; nothing is changed.

What a block needs in words is data in the directive registry (`DirectiveSpec::told_by`), and `render::access` takes its rule for the block from there. Times and repeats that would flash or run on are settled by rule in `render::access::calm`, whose result the audit reads again.

## Why
The owner's browser is a real one, is already signed in and already shows this page, so there is no service to run, no signed link to the draft and no picture to store. It runs only when pressed: the assistant's own proposals are still held to the source rules alone. A pass on every save was rejected because it lays the page out four times, about seven seconds.
