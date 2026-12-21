## Image generation (N15, board A5)
- Settings > AI > Images: switch (off by default), daily cap, price, model, endpoint and its own sealed key; `GET/PUT /admin/ai/images/settings` never returns the key.
- `POST /admin/ai/images/generate` and `/accept`: one to three pictures per request, counted against the daily cap and the monthly cap, prompt scrubbed of secrets; an accepted picture is filed in the media library with its prompt (migration `media.generated_prompt`) and a "generated" chip.
- Editor: a Pictures card in the AI tab with the vector options first, the prompt, four style-rule chips, price and "Today X of Y", Use option and Another try; states for off, no key and limit used.
- `ImageProvider` trait with an OpenAI-compatible adapter and a fake for tests; the upload route's save path is now `save_image`, shared with the accept route.
