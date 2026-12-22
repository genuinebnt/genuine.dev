# Readable drawings

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The assistant's job in an article is largely what is not words. A drawing it wrote could be offered with words on top of
words, and the stylesheet shrank or enlarged drawings until their text could not be read.

## Decision
- A proposal is measured (`render::svg::geometry`) as well as screened for script: text that overlaps, leaves the
  viewBox or is wider than the box it sits in refuses it, the same way for every place a model's Markdown enters.
- A figure's smallest text is shown at 16px or less, and at 11px or more on a phone and 8.5px or more on a desktop; it
  scrolls when the column is too narrow for that.

## Why
The check is deterministic and runs in the server and the editor's WASM, so no browser or model is needed to run it. It
counts characters, which is exact for the site's mono font; it judges only translated text and ignores tall background
bands, so it prefers letting a fault through to refusing a good drawing. Rendering in a headless browser was rejected:
the server has none, and the owner would wait on it.
