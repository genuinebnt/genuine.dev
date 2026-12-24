## Thinking setting for the assistant
- Settings > AI > Models has Thinking: Low, Normal, High or Auto, for the model of the owner's own work. Normal is the provider's default and what a site has until it is changed. In the long-post trial High put in more and worked better, for about twice the money and time.
- Auto thinks hard only while a run writes or changes a post, told by the tools it has called (`infra/agent/thinking.rs`). Readers' answers and the small jobs never use it (`AiSettings::fast_route`).
- A step that may think hard gets 12,000 tokens more room, so the one that plans a post is not cut off. A model that has no such level answers as before.
