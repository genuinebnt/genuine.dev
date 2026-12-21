## The assistant proposes memories from your chats and checks the notes for contradictions
- `POST /admin/agent/memories/suggest` and the "Suggest from my chats" button: up to three lasting preferences from what you typed since the last time, each with a quote that must be in a message, arriving as Proposed (never recalled before you approve).
- `POST /admin/agent/memories/conflicts` and "Check with the assistant" in Clean up: alike notes (cosine 0.55 to 0.92) judged by the model; groups "Contradicts something newer" (you choose which stands) and "Already said by a pinned note"; the quote guard drops any claim whose words are not in the notes.
- Both ask a model only when you press the button, answer "off or no model" without one, and change nothing by themselves.
- "Learn from my posts" (`POST /admin/agent/memories/seed`): proposes habits of your writing from your latest published posts (sample content skipped), each with a quote from a post.
- A proposed note now shows where it came from (`agent_memories.origin`): the words of yours it rests on.
- Export your notes before clearing them: `GET /admin/agent/memories/export` (Markdown or JSON) and "Export Markdown" / "Export JSON" beside Forget on the Memory page.
- "Why was this recalled?" under a note the assistant has used: the latest questions it was shown for (`agent_memory_recalls`, trimmed after 90 days).
