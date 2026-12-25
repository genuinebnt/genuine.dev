# The fields of a block are lines of the message

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: none

## Context
A message can ask for blocks by name, and each has three optional fields: Data, Style and Where (board `redesign/ChatBlocks.html`). What is filled in must
reach the assistant, show under the sent message, survive a reload and a wait in the queue, and come back when the message is edited or sent again.

## Decision
- What is filled in is written under the words, one line for each block: `1. /chart, data "410, 71, 96", style "Lower is better", where end of @post#part`
  (`frontend/lib/agent/blockAsk.ts`). The box, the sent message and the assistant all read those lines. A block left alone has no line.
- Lines that are not exactly what the box writes are the owner's own words and stay in the text.
- A thing named in a field is an `@…` like any other, so it is read again when the message is sent. One that is only a place is sent as the place and
  not with its words.
- The names come from one list, `render::catalogue::asked_blocks`: the box offers it and the assistant's prompt is built from it.

## Why
- It is the same rule as for `@` (ADR 2026-12-25-the-words-of-a-message-are-what-it-points-at): the text already survives everything a message goes through.
- A field of the request beside the text was rejected: it would need a column, and a second path for waiting, copying, versions and export.
