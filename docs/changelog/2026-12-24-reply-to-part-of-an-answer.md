## Reply to one part of an answer

- Selecting words in an answer of the assistant shows Reply beside them (below them on a phone, clear of the system's own menu). The next message is then about those words. More has the same for a whole answer, and ⌘K and `/reply` reply to the last one. Drawn in `docs/redesign/ReplyRateSearch.html`.
- What is replied to goes along word for word, so the assistant knows which part is meant even when that answer is no longer in what it is given of the chat. Later questions keep a short form of it. The server finds the answer itself and says whether words the owner did not write may be in it.
- The sent message shows what it replies to on one line. Pressing it goes to that answer and lights it, and "Back to where you were" returns. A reply always goes to the end of the chat; going on from an earlier point stays "Go on from here".
- Regenerate, Edit and resend, Retry, a message waiting its turn, a copy of a chat, a pinned question, the export and the backup all keep it. While an answer is being written a reply waits for it instead of steering it.
- Migration `20261224234350_reply_to_an_answer` adds `reply_to` and `reply_quote` to `agent_thread_turns`, both empty for every older turn.
- A message sent in the panel is brought into view also when the owner had scrolled up.
