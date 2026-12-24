# OpenRouter is a provider of its own, and says what each of its models can do

- Date: 2026-12-24
- Status: ✅ accepted
- Adds to: ADR 2026-12-24-a-key-per-provider

## Context
OpenRouter could be used as a compatible server with its address typed in. Its models are named `maker/model`, so the site did not
recognise them: they were taken to read text only, and models that draw, compose or work in batches were offered beside the ones that chat.

## Decision
`AiProviderKind::OpenRouter` (`openrouter`, environment key `OPENROUTER_API_KEY`) has a fixed address and goes through the client library's own
OpenRouter dialect, so an answer carries what it cost and the usage log takes that number.

- **The list** is `/models/user`: what the owner's key may use after the privacy choices made at OpenRouter, and it refuses a wrong key, which
  the public list does not. Only models that answer a chat in words are offered (`infra::ai::openrouter::is_for_chat`), each with whether it
  sees pictures and can use tools; the settings say what is missing and warn when a picked model has no tools.
- **Pictures, PDFs and speech** are sent to a model when OpenRouter says it takes them. That is asked per model without the key, kept in memory
  for an hour (a minute after a failure), and falls back to the client library's catalogue, then to text only.
- **The output cap** gets room to think only for a model that thinks, and never passes the model's own longest answer.
- A tag (`:free`) makes another model there, so it does not stand for the untagged name when the daily check looks for retired models.

## Why
Storing what a model can do beside its name in the settings was rejected: an alias such as `~maker/model-latest` changes under the same
name, and three places (your model, the readers', the extra ones) would each hold a copy to refresh. Models without tools stay in the list
because edits, summaries and alt text work on them.
