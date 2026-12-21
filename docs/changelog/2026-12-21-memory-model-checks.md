## The assistant proposes memories from your chats and checks the notes for contradictions
- `POST /admin/agent/memories/suggest` and the "Suggest from my chats" button: up to three lasting preferences from what you typed since the last time, each with a quote that must be in a message, arriving as Proposed (never recalled before you approve).
- `POST /admin/agent/memories/conflicts` and "Check with the assistant" in Clean up: alike notes (cosine 0.55 to 0.92) judged by the model; groups "Contradicts something newer" (you choose which stands) and "Already said by a pinned note"; the quote guard drops any claim whose words are not in the notes.
- Both ask a model only when you press the button, answer "off or no model" without one, and change nothing by themselves.
