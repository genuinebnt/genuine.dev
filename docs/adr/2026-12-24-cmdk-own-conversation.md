# ⌘K's assistant keeps a conversation of its own and answers its changes itself

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: the part of `2026-12-23-palette-one-window` that kept approvals out of the palette

## Context
Each opening of ⌘K started another conversation and lost what was typed, and a change the assistant asked for there could only be answered in the chat. The owner asked how the two keep in step, wanted them to be separate conversations, and chose "Build all of it" for the drawings.

## Decision
- ⌘K has one conversation at a time, held by `useAskConversation`. Closing the palette puts it away and leaves its answer going. The first row of the assistant, "Go on where you were", brings it back, with the words left half typed. `keptPlace` remembers it for the tab, so a reload finds it too.
- A question starts a new conversation unless the owner is in one. Both are threads in the same history.
- A change is shown and answered in ⌘K with the chat's own parts (`WaitingCards`, `ProposalCard`, `Changes`), and the answer goes through `answerWaiting` like every other one. They load with the first answer, so a reader's ⌘K does not carry them.
- "Open in the chat" hands the conversation over at any moment. ⌘K lets go of it, and a chat that was already following it takes over what the answer asks of a browser.
- Files, Ask/Edit/Auto and Plan first are only in the chat.

## Why
The earlier decision feared two places that can approve a change. Since `answerWaiting` became the only way to answer, with every place told of it, a card answered in one place leaves the others at once, and a second answer is refused by the server. Showing the chat's conversation in ⌘K as well was rejected: a quick question would then land in the middle of longer work.
