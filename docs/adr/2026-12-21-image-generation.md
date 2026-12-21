# Image generation is a switch, a key and a cap of its own, and the editor offers vector first

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §68 N15 and board A5 ask for generated pictures (a header or an inline image) with the prompt, the rules, the price and a daily cap in view. The writing model's key and monthly cap do not fit: a picture is a different provider, a different bill, and the draft's text leaves the server only because the owner pressed a button.

## Decision
- Settings live in one site blob (`image_generation`, `domain::image_generation`): switch (off by default), daily cap (default 10, 1 to 100), endpoint (https only), model, price per picture in cents, and the provider key sealed with `secret_box`. The switch cannot be saved on without a key. The client sees only the last four characters.
- One adapter speaks the OpenAI images API (`POST {base}/v1/images/generations`, base64 replies), so any compatible provider works through the endpoint field. It sits behind the `ImageProvider` trait; tests use `FixedImages`, which records the prompts it was given. There is no second provider adapter yet.
- `POST /admin/ai/images/generate` admits the request in order: switch, key, one to three pictures, today's count against the daily cap (counted from `ai_calls` rows of kind `image`), then the monthly upkeep cap. The prompt is scrubbed of secrets (`domain::start_post::scrub_secrets`), cut to one line and 800 characters before it leaves. Each picture records an `ai_calls` row priced from the setting, so spend by feature shows it.
- `POST /admin/ai/images/accept` files the chosen picture through the same path as an upload (`save_image`) and stores the prompt in `media.generated_prompt`; `generated` is true whenever it is set, and the media library shows a "generated" chip.
- The editor card (Pictures chip in the AI tab) offers the vector options first (draw it as SVG through W14, pick from the covers), then the raster options. Nothing reaches the post before "Use option": a header sets the cover and its alt text, an inline picture is inserted after the block. The four routes are classified `EXCLUDED` for the assistant: a tool that spends money and sends the draft out is a button.

## Why
A separate switch, key and cap keep a surprise bill impossible: off means no request can leave. Counting from `ai_calls` needs no new table. An OpenAI-compatible endpoint covers the common providers without a second adapter nobody has run. Rejected: reusing the writing model's key (a different provider and bill), a monthly cap only (ten pictures can cost more than a month of text), and letting the assistant call generate itself.
