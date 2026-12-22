## The assistant reopens the open chat after a reload

- The conversation that is open is remembered in the browser (`lib/agent/currentThread.ts`): a reload, on the Assistant page or with the pane, shows it again and rejoins an answer still being written. New chat starts fresh, and a tab keeps its own conversation.
- A message typed while the conversation is still loading waits for it instead of starting a second conversation.
