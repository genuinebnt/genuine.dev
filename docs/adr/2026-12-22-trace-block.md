# Trace block

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A finished assistant run can be exported as a scrubbed, content-addressed copy (ADR for the run export). A post needs a way to show one to readers without exposing the run store or the working notes.

## Decision
A post names a copy by its hash in `:::trace <hash> "Caption"`. The renderer emits only a placeholder figure; a small client module loads the public, immutable copy and builds the scrubber. The block carries no run data in the post's own HTML.

## Why
- The post stays small and cacheable, and a copy cannot change under a published post because its name is its content.
- Loading on scroll keeps posts without a trace free of any extra request.
- Building the steps in the browser from text nodes, not HTML, means a run that quotes markup cannot inject it.
- Rejected: inlining the steps into the post's HTML (bloats every render and freezes an old format into stored output) and an iframe to an admin view (leaks the run store's shape and needs auth).
