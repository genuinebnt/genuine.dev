# SVG cleaning is a deterministic Rust module that is also the SVG sanitizer, with its own small XML reader

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan W16 asks for a cleaner for pasted Figma and Excalidraw SVG (strip editor leftovers, map colours to tokens, semantic ids, accessible name), and says `:::svg` is unsanitized passthrough today. The editor needs it in the browser (WASM) and the API may need it later. The render crate has no XML dependency, and the plan named `quick-xml`.

## Decision
`render::svg` does the whole job with no model: a bounded tolerant reader (`xml.rs`), an allowlist sanitizer, colour mapping against the theme table the accessibility audit already copies from `_tokens.scss`, and a naming plan (`names.rs`) from labels and geometry. It exposes one function, `clean(source, options)`, and the editor calls it through the `clean_svg` WASM export. A model's words (title, description) are inputs, never decisions. Ids the owner chose are kept; only generated ones are renamed.

## Why
A new dependency on the WASM path costs size and a lock change for a format subset this small; the reader is 300 lines with limits and a fuzz test, and the allowlist (not a denylist) is what makes it a sanitizer. Deterministic output is testable and idempotent. Rejected: renaming every id (a post's CSS may name one); changing the renderer's `:::svg` to sanitize on publish (it would change published posts; the owner decides); mapping colours to the nearest token without a threshold (it would repaint a drawing's own palette).

Not done: sanitizing in the renderer (done since: ADR 2026-12-22-drawings-are-made-safe-on-the-page), the model route for names and descriptions, and a colour-space-correct distance (redmean is close enough for a threshold).
