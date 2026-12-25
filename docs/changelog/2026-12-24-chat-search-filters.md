## Search old chats by what is in them

- The search of the assistant's conversations takes filters beside words: about a post or a series, has a drawing, code, a file, a link or a change it made, is marked wrong or waiting for you, and when it was asked. They are offered under the field, stand below it as chips, and can be typed (`has:drawing`, `in:why-queues-stall`, `is:wrong`, `after:7d`, `on:12 dec`). Until now only the exact words of a title, a question or an answer could be looked for. Drawn in `docs/redesign/ReplyRateSearch.html`.
- What is asked of an answer must hold for one and the same answer, so "queue" with a drawing finds the answer that has both, not a chat that has them apart. A drawing counts wherever it went: written in the answer or put into a post, which the journal of changes knows.
- A result opens at the answer that matched and lights it. Before, every chat opened at its end. When that answer is in another version of the chat, it says so and offers to show it.
- `ConversationFilter` gained `about` and `turn`, and `Listed` the run its hit is from. The store still knows only turns and words; `infra/agent/thread_search.rs` turns files, changes and series into runs before it asks. Both stores pass two new conformance tests.
- The shared search field can offer things that are not text (`offers`), under headings.
