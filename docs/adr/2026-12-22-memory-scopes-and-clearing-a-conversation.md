# A conversation knows what it is about, and clearing one sets its parts aside for 30 days

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
A note can be kept for one post or series (plan §5), but every run asked for the site-wide notes only, so such a note was never used. The clean-up judged the same pair of notes again each time it ran. Plan §54 and the board "Clear a session" ask for four separate choices when a conversation is cleared.

## Decision
- The browser sends the slug of what is open. The server decides the scope (`memory_scope`): the post, plus the series it is a part of. `agent_threads.about_scope` and `about_ref` keep it, so a later turn asked with nothing open recalls the same notes. A rename of a post or series moves the scope with it.
- `agent_memory_verdicts` keeps each judgement of the clean-up under a digest of the words compared. An edited note has another digest and is judged again. The rows go with their notes.
- `agent_thread_clears` has one row per clearing: the working memory it took, the notes it moved to the Trash and the runs to delete. Undo puts all of them back. The daily job deletes for good after 30 days.
- A pinned note is never moved by a clearing, and a conversation with a run still going cannot be cleared.

## Why
The scope is worked out on the server because the slug comes from a page and must not be able to name a scope that does not exist. Setting aside, instead of deleting, is what lets four ticks share one Undo.
