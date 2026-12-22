## Go on from any point of a conversation, and see what the assistant is given (§41)

- Every answer has "Regenerate" and "Edit and resend", and "More" has "Go on from here". The turns after it are kept: a "2 / 3" switch goes between the versions, and each version carries its own turns on.
- "Context" on the Assistant page lists what went with the last question (style sheet, memories, earlier turns, what tools found, the page) with exact sizes in characters and a total (the board draws tokens, which could only be estimated). The parts of the conversation can be taken out and put back.
- A message queued while a run works survives a reload, and is sent to the conversation and the place it was typed for.
- "Start a draft from it" opens a new draft with the answer in it; "Add to ideas" keeps it as an idea.
- Migration `20261222165156`: new columns on `agent_threads` and `agent_thread_turns`, older turns linked in the order they were asked (ADR 2026-12-22-conversation-branches).
- What the assistant says after using a tool starts a new paragraph. It ran into the line before it, so a heading or a list there showed as raw `##` marks.
- In development, where the API has its own port, the browser can read the conversation's id again. Since the sign-in became a cookie it could not, and every message started a new conversation.
- A draft started from an answer (or from notes) opens with its words also when the page renders twice, and "More" stays on a phone's screen.
- Files follow the way the conversation goes: the model is not shown those of a way that was left, "Edit and resend" brings a question's files back to the box, and "Context" lists them.
- A draft started from an answer that may repeat a stranger's words is marked as imported until it is published, and an idea from it keeps only your question. Everything an "Ask" button or a page chip hands over says whether it may hold such words.
