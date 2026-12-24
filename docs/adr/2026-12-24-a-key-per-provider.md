# A key per provider, and models picked from what they offer

- Date: 2026-12-24
- Status: ✅ accepted
- Adds to: ADR 2026-12-24-readers-stay-on-their-own-model

## Context
Settings → AI held one provider, one key and two typed model names. The owner asked for the models to be lists once a key or several keys
are there, and what happens when new models come out or old ones are retired.

## Decision
`AiSettings.api_keys` (`ProviderKeys`) holds at most one key for each provider, and each of the two models names its own provider
(`provider`, `fast_provider`). Settings saved with the single `api_key` are read as the key of their `provider` and written in the new shape
at the next save. `PUT /admin/ai/settings` takes only the keys that change.

The lists are read from the providers when the page opens (`GET /admin/ai/settings/models`, `infra::ai::model_list`) and kept nowhere, so a
new model is there the day it comes out. What cannot chat is left out by its name. A name can still be typed.

A model counts as retired only when its provider says so: it is not on the list, and asking for it by name answers "not found", because a
provider also takes names it does not list. A compatible server is taken at the word of its list. A provider that cannot be asked changes
no verdict. The `models` job (`infra::ai::model_check`) asks once a day about every chosen model, the extra ones too; the `ai_model_gone`
detector turns what it finds into a card on the admin home and the AI page.

A model whose provider has no key is a route that fails at once, so the other model still works and nobody is passed on to a model they were
not given.

## Why
The site never picks a replacement itself: a model decides what an answer costs and how good it is, and the owner said on 22 December that
they want no backup model. Keeping the lists in the database was rejected: a copy would be the one place where a new model is missing.
