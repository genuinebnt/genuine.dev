# The text-quote anchor type and its search live in agent-core; the frontend keeps a port held to the same cases

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
ADR 162 tied a reference to its sentence with a text-quote anchor, but the only code that could find the sentence again was `frontend/lib/textQuote.ts`. Plan §39 wants anchors to address passages for the backend too (review-link triage, typed block operations).

## Decision
`agent_core::anchor` owns `TextQuote`, `anchor_for` and `locate_quote`; the backend's `domain::references::TextQuote` is that type. The editor still searches in TypeScript, because an editing surface cannot pay a round trip per keystroke. The two ports are held together by `agent-core/contract/text-quote-cases.json`, run by both test suites. Offsets are UTF-16 code units. The blocks searched are `render::editor::block_texts`, the top-level blocks of the codec's tree read the way the editor reads them.

## Why
Compiling the Rust to the existing render WASM would give one implementation, but it would put an anchor search in the editor's hot path behind an async boundary and grow the WASM for one function; shared cases cost a JSON file and catch drift. Rejected: storing block ids in the Markdown (plan §39).
