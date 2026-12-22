# Data blocks

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context

Benchmark numbers, memory layouts and things a reader can try had no `:::` block, so an author needed another tool for them and the assistant could only draw them by hand, coordinate by coordinate.

## Decision

A block that shows data is written as that data, and the server draws it. `:::chart` takes a table and renders HTML and CSS, not SVG. Each new block is a catalogue entry, so the editor, the feed fallback and the assistant's insert tool follow from it, and a test requires every block a post can hold to be writable through that tool.

## Why

A model that types numbers into a table cannot misplace a bar or overlap a label. HTML keeps the text at its own size on a phone, where a scaled drawing shrinks it, and needs no script in the reader's browser. Rejected: Mermaid's `xychart` as the only chart (no legend, no table, drawn in the browser) and a charting library (a script on every post for a picture that never changes).
