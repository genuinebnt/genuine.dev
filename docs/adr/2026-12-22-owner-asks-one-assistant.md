# The owner's Ask cards ask the assistant, on public pages too

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context

ADR 193 gave every Ask card one preview and two places to open it: the assistant for the owner's cards, a small answer drawer for the
readers'. The owner reads their own site signed in, so on public pages their answers went to the drawer, which cannot be expanded and
keeps no conversation, while every admin page opened the assistant.

## Decision

- `useCompanion` picks who answers a reading card. A visitor asks the guests' helper and the answer opens in `AnswerDrawer`. The
  signed-in owner, with the assistant on, asks the assistant (`useAssistantAsk`), and Open shows that conversation in it.
- `ownerQuestion` turns the card's request into a prompt, the page it is about and Ask mode: a reading question proposes no changes.
  Words picked on the page go with it as words from outside.
- `followQuestion` in `lib/agent/ask.ts` is the one way to ask from outside the chat. The conversation is known before the first
  word, so Open works while the answer is written, and tools the browser runs are answered as the chat answers them.

## Why

One place for the owner's answers means one history, one window to move and expand, and follow-ups with the assistant's tools. Copying a
finished guest answer into a conversation was the smaller change, but Open would have had to wait for the end, and the owner's questions
would have kept counting as visitors'. The cost is that these questions run on the assistant's model and budget.
