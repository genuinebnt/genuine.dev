# One small bar, eased by the browser

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: none

## Context
ADR 2026-12-23-one-progress-line gave the page's progress one part. The small bars on cards, rows, dialogs and the assistant were still copies: some a gradient that stops at a share, some a scaled fill, some a width, one eased in script (`SmoothFill`) and most with a reduced-motion rule of their own.

## Decision
- `components/ui/FillBar.tsx` and `styles/_fill-bar.scss` draw every bar that shows one share. `fraction` is 0 to 1, or `null` while nobody can say, which slides. `kind="knob"` is the large one of board 42, `kind="edge"` lies along a card's lower edge.
- `--filled` is a registered property, so one CSS transition moves the fill and the knob together. No script runs for it.
- A place says how wide its bar is and where it lies, and may name its colour. `lib/fillBar.test.ts` fails a bar drawn by hand.
- Several parts side by side (a series' pieces, the reach bar, the reading track on Home) and the charts in Analytics keep their own drawing: they compare things, and a chart has its own scale. `:::now-progress` is a block of an article, drawn by the renderer.

## Why
Easing a registered property repaints a strip a few pixels high, where `SmoothFill` moved it on the compositor. For a bar that changes once in a while the difference cannot be seen, and it no longer needs a script, a ref and a frame loop for each row of a table.
