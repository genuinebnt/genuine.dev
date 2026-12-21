---
name: genuine-design-language
description: The site's visual rules: theme tokens and accents, the k-* kit, motion tokens, logical CSS. Load before proposing any style, colour, spacing or motion, or judging whether something looks like the site.
tools: []
---
# Genuine design language

## Overview
The site is themed with CSS custom properties: light and dark, theme families kept in the database, per-page overrides and per-topic fixed accents. A style that works is one that borrows from those tokens and the shared kit, so it follows every theme and accent without being touched again. The facts (the exact token names and their values) live in the stylesheets and the boards; this skill is the rules for using them. Read [docs/redesign/MOTION.md](docs/redesign/MOTION.md) for motion and the board for the screen you are on.

## When to use
- Proposing or judging a colour, a spacing, a type choice or an animation.
- Writing a stylesheet or component change, or briefing someone who will.
- Not for the structure of a post's blocks (`article-blocks`) or for checking a finished change against its board (`design-critic`).

## Process
1. Colour: take it from a token. The accent is one variable (`--acc`) and everything that should follow it does through that variable (focus ring, caret, selection, placeholder, field focus border), so a topic or page override recolours all of it at once. Status colours are tokens too (`--bad`, `--warn`, `--grn`, `--pink`, `--vio`), mixed with `color-mix`; ink on a filled accent is `--on-acc`. A literal hex is a bug in a theme you did not test.
2. Components: use the `k-*` kit classes (buttons, tiles, tooltips, skeletons, reveals) before writing a new one. A tooltip is `data-tip` on the element, never the native `title`.
3. Motion: a duration comes from the tokens `--dur-fast`, `--dur`, `--dur-slow` and `--stagger`. They carry the motion scale, so the site's slow-motion, calm and reduce-motion settings reach your animation; a raw `0.25s` ignores all of that. Only a duration that is a fixed texture or a position (a long sheen, a delay that is a place) may be a literal, and the line says why in a `motion:` comment. Everything is time-based, so it runs the same at any refresh rate. One moment at a time; a stagger stops after eight items.
4. Reduced motion (the OS setting or the site's switch, `html[data-motion="reduce"]`) makes durations instant and removes autoplay. Design the still state first; motion is added to it.
5. Direction: new CSS uses logical properties (`margin-inline-start`, `inset-inline-end`, `text-align: start`) so right-to-left readers get a mirror, unless a line is truly physical (a canvas, code, a graph) and says so.
6. Scrolling: every region with `overflow: auto` or `overflow-y: auto` also has `overscroll-behavior: contain`, and a flex-column scroll child has `min-height: 0`. Otherwise scrolling past its end moves the whole page.
7. Say what you borrowed: the token, the kit class, the board section. A reviewer should be able to check each choice against something that exists.

## Red flags
- Hex colours, raw durations or `left`/`right` in new CSS.
- A new component that copies the look of a kit class instead of using it.
- Motion with no still state, or two things animating for attention at once.
- A screen with no board section being styled from imagination.

## Verification
Each colour, duration and component in your proposal names the token, kit class or board it comes from; there is no raw duration, hex literal or physical-direction property in it; every scrolling region has `overscroll-behavior: contain`.
