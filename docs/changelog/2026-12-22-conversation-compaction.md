## Long conversations and long runs keep what matters

- After a turn ends, the fast model folds the turns that are no longer shown whole into a summary kept on the conversation. A follow-up reads how the conversation began, that summary, the proposals still waiting and the four newest turns, instead of losing the oldest ones to a size limit.
- Inside one run, once the conversation passes 200 000 bytes, the oldest tool results are replaced by a short note (a stored result keeps its handle). Instructions, what was said and the newest results are never cut.
