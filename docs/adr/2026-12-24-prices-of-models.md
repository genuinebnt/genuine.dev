# A model is charged at its list price, the owner's, or the dearest of its kind

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §42 asks for a price table and had no source of prices. The client library ships a list of models with their prices and puts
a cost on every answer from it. A model that list does not know came back without a cost and was written down as $0: with a cap of one
cent, 69 calls and 1.4 million tokens went through (found by the readiness check of 2026-12-24). Models are used before a list knows them.

## Decision
- `infra::ai::prices` shows the list price of each model in use and keeps the owner's own in `site_settings.ai_model_prices`, by
  provider and model.
- Without either, a model is taken to cost what the dearest current model of its kind does (its name without the version), or the
  dearest of its provider when it is the first of a kind. Settings says so, and the owner can type the real price.
- A compatible server's model has no price until the owner gives one, and Settings says that the cap does not stop it.
- `Call::charged` hands the price to the two places that turn an answer into a cost (`usage_of`, `RigModel::with_pricing`), so the log,
  the cap, a run's budget and Analytics agree. Text read from a cache or written to it costs the share of the input price that the list gives for
  the model, or for the models like it (added 2026-12-25: counted in full, an ordinary change to a long post ran into a run's limit).
- The assistant cannot reach the route: a wrong price would let it past the cap.

## Why
- A price list of our own was rejected: it would be out of date the day a provider changes a price.
- Refusing a model without a price was rejected: a new model could not be used until a release.
- The provider's dearest for every unknown model was rejected: a small model would be charged forty times over and stop the month early.
- Giving the price to the client library as facts about the model was rejected: it reads the same facts to decide what a request may
  hold, so a model it does not list would have lost its pictures.
- For a compatible server a guess was rejected: it may be free, or resell anything.
