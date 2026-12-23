# What moves with nobody touching the page is moved by the graphics card, and rests off screen

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: nothing (extends M172, "Loops pause off screen")

## Context

Measured at rest, two seconds after loading: Home kept the page's own thread busy for 257 ms of every second, an article for 280 ms, the
admin home for 57 ms, on a fast machine. On a phone it is about four times as much. The cause was not how much moved but how: one live dot
drawn with a growing `box-shadow` makes the browser go through styles, layout, painting and hand-over of the whole page for every frame of
the screen. It did so for a dot in the footer that was thousands of pixels away. An animation the graphics card could run is also given
back to the page once it is far off screen.

While scrolling, seven times in two seconds, the browser restyled every element of the page: rules such as `.row:has(.acts) b` put every
`<b>`, `<span>` and line of code in the set that is restyled when any `:has()` may have changed its answer.

## Decision

- An endless loop animates `transform` and `opacity` only. The shared shapes are mixins in `_tokens.scss`: `dot-ping`, `dot-breath`,
  `dot-beat`, `waiting` (skeletons) and `colour-line`.
- `lib/loops.ts` rests every endless loop while it is off screen. No component does this for itself.
- Lit words (`.rgb`) are the exception, since a gradient cut to letters has to be painted: they move by the clock in 16 steps a second.
- What follows the scroll goes through `followPage` (`lib/pageFrame.ts`): all measuring first, then all changes, once a frame. What a
  scroll leaves in browser storage is written when it ends (`lib/whenStill.ts`).
- After `:has()` a rule names a class that is not one of an article's thousands, or sets a custom property on the element that has the
  `:has()`. `lib/stylesheet.test.ts` fails anything else.

## Why

At rest Home now takes 87 ms a second and an article none. On a phone-sized screen scrolling through an article, twice as many frames are
drawn, and the longest single restyle went from 237 ms to 16 ms.
