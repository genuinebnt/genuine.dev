---
name: design-critic
description: How to check a proposed UI change against the board and the site's rules before it is accepted. Load when judging a design, a stylesheet change or a new screen.
tools: [editor.audit_access]
---
# Design critic

## Overview
A design change is right when it matches the board for that screen and keeps the site's own rules. The boards live in `docs/redesign/` (one `.dc.html` per screen or family) and the rules are enforced by scripts in CI, so a critique names the rule, the board and the evidence, not a taste.

## When to use
- Reviewing a proposed stylesheet or component change, or a new screen.
- The owner asks whether something "looks right" or "is finished".
- Not for the wording of strings (that is `voice`) or the blocks inside a post (that is `article-blocks`).

## Process
1. Find the board section for the screen. A screen without one needs a board drawn first; say so instead of reviewing it.
2. Compare structure, states and copy to the board. Missing empty, loading and error states are findings.
3. Check the rules that CI also checks, and name which: new CSS uses logical properties (`margin-inline-start`, not `margin-left`) unless the line says why it is physical; every transition and animation takes its time from the motion tokens (`--dur-fast`, `--dur`, `--dur-slow`, `--stagger`), which carry the motion scale, not a raw `0.25s`; every new region that scrolls (`overflow: auto`) has `overscroll-behavior: contain`, and a flex-column scroll child has `min-height: 0`; components come from the `k-*` kit, not one-off copies.
4. Check behaviour the boards promise: reduced motion (the OS setting and the site's own switch) makes durations instant and removes autoplay; a loop pauses off screen; the layout holds at 390, 820 and 1440 pixels wide with no horizontal page scroll.
5. Check colour: text clears 4.5:1 in both themes and in each topic accent; colours are tokens, not literals; a status is never colour alone.
6. Where the page has blocks or drawings in a post, run `editor.audit_access` for the access and motion rules the editor applies.
7. Report each finding with the rule or board section, what you saw, and the smallest change that fixes it. Order them by what the reader would notice first.

## Red flags
- "Looks fine" with no board or rule named.
- A new raw duration, a physical-direction property or a scroll region without `overscroll-behavior` that CI would reject later.
- Fixing a screen's symptom with a one-off style when a kit class or a token exists.
- Motion that cannot be stopped, or that plays while the tab is hidden.

## Verification
Every finding names its board section or rule, the screen was compared at the three widths and in both themes, and you can say which of the CI style checks (logical properties, motion durations) the change passes.
