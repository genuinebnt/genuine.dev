# The words of a message are the record of what it points at

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: none

## Context
The owner approved pointing at things in a message to the assistant with `@` (board `redesign/ChatBlocks.html`): a post, a series, or one section or
drawing in a post. Until now `@slug` copied a post into the message box's own state. That copy was lost on a reload, was missing when a question was
sent again, and could be older than the post by the time a waiting message went out.

## Decision
- What a message points at is in its words and nowhere else: `@queue-crash`, `@series/queues`, `@queue-crash#retries`. The cards over the box, the marks
  in a sent message and what the assistant is given are all worked out from them (`frontend/lib/agent/pointAt.ts`). There is no list beside the text to
  keep in step, and nothing new to store.
- It is read again each time the message is sent, as the post is written on now, pending changes included, because that is the text the editing tools change
  (`GET /admin/docs/{slug}/parts`). A part that is gone stops the send and opens the menu on what is there.
- A part is named by its own words: a section by its heading, a block by its caption, one with no caption by its kind. A name that is taken gets a number, as
  heading links on a page do. `domain::parts` cuts a post up with the same rules as the block tools (`domain::block_ops`), so a `:::` block with blank lines
  in it stays one part, and each part carries the words those tools accept for "right after this".
- What is pointed at stands before what happens to be open. When it is all too long the server cuts the middle, and what the owner named matters more.
- A message that points at something waits for a run that is going, since only words can join it halfway.

## Why
- Anything kept beside the text has to survive copying, waiting, editing and resending. The text already does.
- An imported draft stays someone else's words (docs/AGENT-THREATS.md T1) in every form it can be pointed at: whole, one part, or through a series that holds it.
