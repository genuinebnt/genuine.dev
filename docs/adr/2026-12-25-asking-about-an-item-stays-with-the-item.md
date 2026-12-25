# What is asked about an item of a post, and its versions, stay with that item

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: none

## Context

Ask on a block or on selected words sent one request and showed one answer in a card that lived only on the page. An answer could be kept or thrown away, not improved, and it was gone when the page was left. Each kind of item had a card of its own (`ComposeCard`, `SuggestCard`, `DrawingAskBox`, `RewriteCards`, `ImageAssistCard`). The owner asked "Why is each chat different" and "i can't improve it or tell something else? No chat?" (2026-12-25), and picked "Build it, but keep it out of the panel" for the board `redesign/AskOnItem.html`.

## Decision

- An item is one or more whole blocks, or the place where something is to be added. Its **talk** (`frontend/lib/editor/talk.ts`) has the author's own text, whole versions of it, and what was asked and answered. The draft changes only when a version is kept.
- Where an item is belongs to the editor's state (`components/editor/extensions/itemTalks.ts`). It follows its blocks through every edit and finds them again by what they say after an undo, a move or a reload.
- One place asks (`components/editor/talk/answer.ts`) and picks the way by what the item is: a figure or code by its changes, so that each has a tick; text, a table or something new whole; a question in words. Every answer goes through the checks that were there: renderer, sandbox, script and contrast.
- An ask from anywhere else in the editor (a check, `/ai`, Turn into, a tool) is a `Task` given to the item's box. No other card proposes a change to one item. Changes to many places of a post at once (passes, Cut to N, the assistant's own proposals) stay word-level diffs, `RewriteCards`.
- Talks are stored with the post in `document_item_talks`, one row for each item, as JSON whose shape is the editor's own. The server checks its size and count and never reads it. The 80 last changed are kept for a post.
- Item asks stay direct requests to `/api/admin/ai/compose`, not runs of the assistant. The panel does not show or know them.

## Why

- A whole version, not a patch on the one before, can be looked at, compared and gone back to in any order.
- A talk as an assistant conversation was the other choice on the owner's card. It would have cost a run with its tools and history for every small ask, and filled the panel with "Shorter".
- The model is given what was said before as text in the instruction, and only the version looked at as material, so a long talk does not cost more with each ask.
- Stored apart from the post's text, a talk cannot end up in a published post, an export or a revision.
