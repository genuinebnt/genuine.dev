# A panel is a tool that asks different models and has a judge read the answers by letter; the default is a swarm of one

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
The owner wants several models working at once, from different providers, able to check each other, with the number
configurable from 1 and the single-model workflow staying the default (AGENT-PLAN §69). Extra models exist as routes
(ADR 209); nothing used them together.

## Decision
- `models.panel` is a T0 host tool in a `models` pack. It sends one question to up to *swarm size* models in parallel (the main
  model, then each extra model by its own name, so one model is never counted twice), then one judge call compares them.
- The judge sees the answers as A, B, C with no model names, and is told to weigh reasoning and facts, not length or tone.
  It answers in JSON (`agree`, `differ`, `strongest`, `confidence`, `note`); anything else is kept as its own words.
- The swarm size is the owner's setting, 1 to 6, default 1, kept in `site_settings.ai_swarm_size`. At 1 the `models` pack is left
  out of the owner's roster, so the tool is not offered and no run changes. The assistant cannot change the size.
- A panel checks the asking run's budget first, checks the monthly cap, counts all its calls as the run's spend and writes each
  to the usage log. A member that fails is reported; with fewer than two answers there is no judge call.

## Why
A tool inside the run keeps every guard (budget, cap, cancel, scrubbed keys) and needs no new run type. Anonymising the answers
reduces a judge's habit of favouring its own style. Hiding the tool at 1 keeps today's workflow identical rather than adding a
refusal the model has to read. Rejected: a router that always asks several models (cost and a new failure mode for choices that
are known), and persistent worker agents per model (no need yet; a panel is one question).
