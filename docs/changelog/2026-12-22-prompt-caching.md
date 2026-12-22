## Assistant runs use the provider's prompt cache

- A run's requests mark where the cache may end (tools, system prompt, conversation so far), so later steps and follow-ups re-read them at the provider's cache price instead of paying for them again. One-shot calls with no tools mark nothing.
- A note added mid-run now goes at the end of the conversation, not into the system prompt, which would have lost the cache.
- Cache read and write tokens are kept on every step and in the usage log (`ai_calls`), and the run card says what share of the input came from the cache.
