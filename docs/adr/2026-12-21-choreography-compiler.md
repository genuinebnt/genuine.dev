# Animation is steps on named parts that compile to stepped frames, a timeline and CSS

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan W15 asks for animation a model can write without writing CSS: ordered steps on target ids, `transform` and `opacity` only, durations from the motion tokens, a reduced-motion version generated with it, and rules (no flashing, a time cap). The post's sanitizer removes `<style>` from SVG, so keyframes cannot live inside a diagram, and the site has no per-post stylesheet.

## Decision
`render::svg::choreo` compiles steps (show, hide, dim, move) against a drawing's ids into three forms. The one the editor places is a `:::diagram-sequence`: the drawing as it starts and after each step, with state as `opacity` and `transform` presentation attributes. It is stepped by the reader, so nothing autoplays and no reduced-motion path is needed. The timeline feeds the preview's scrubber (WAAPI on the card's own copy of the drawing). The CSS form uses the duration and curve tokens and ends with a reduced-motion block; it is offered to copy, not placed. The vocabulary is an action, not a property, so "transform or opacity only" holds by construction and the model cannot ask for a layout property.

## Why
The stepped form is the only one that works inside the current sanitizer and reading model, and it is the accessible one. A vocabulary of actions is easier for a model to use correctly than property names and gives the verifier something to reason about (a part that first appears starts hidden). Durations are the three tokens, so a story's length is the sum of known numbers and the cap is checkable. Rejected: free CSS or `<animate>` in the block (stripped, and unbounded); a scripted player (more code on the page for what stepping already gives); per-step millisecond durations (off the tokens).

Not done: a place for the CSS in a post, groups, and the assistant-page tool.
