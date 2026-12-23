# AI requests are kept one by one, and never their words

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: the Usage, Recent calls and Quality panels of the numbered ADR 056

## Context
The owner compared Google's monthly figures for the Gemini key with the site's and could not tell what had used the tokens, what failed,
or what runs without being asked. `ai_calls` held one row per successful call, with no model, time, result or starter; refused calls and
some vectors were not written down at all. Labels opened with the owner's own instruction.

## Decision
- Every request to a model is one `ai_calls` row, written by `infra::ai_usage` around the provider ports (`Metered*`), whatever came
  of it. A caller describes the work once (`Call::by_owner`, `by_itself`, `by_reader`) and cannot reach a provider without it.
- A row says what ran, on which post, for whom, on which model, how long it took and how it ended. It never holds what was asked or
  answered: labels are fixed words of the app, and the text is kept only as a short hash that shows the same words going out twice.
- Requests of one thing that happened share an `action_id`; repeats of a job on one post fold into one line of the log when it is read.
- Rows are kept 90 days. Each day's totals per feature, model and starter go to `ai_call_days` for good.
- The key's limits are site setting `ai_key_limits`: the owner's own numbers first, then what the provider named in a refusal, then the
  provider's published free limits. A key's day is the provider's own (Google starts it at midnight in California).
- Jobs that run by themselves ask `background::admit_by_itself`, so they can be held until the key's next day, or for the glossary run
  once a week.
- All of it is read on one page, Analytics → AI, with an Overview and a Log. Settings → AI keeps what is set, not what was used.

## Why
- Recording inside the provider wrapper means a new feature cannot forget to. Each caller writing its own row is how refused calls and
  reindexing were missed before.
- Folding when reading keeps the exact requests, so another way to group them needs no migration.
- Google's figures count per project, so they include every other place the key is used, such as tests. They will stay higher than ours.
- Reading the provider's own billing instead would need a second credential and would still not say which feature asked.

## Consequences
- A new background job uses `admit_by_itself` and `Call::by_itself`, and says with `was_useful` whether it got anything out of it.
- Rows from before this have no model, time or result; the page counts them and shows a dash where nothing is known.
- What a free key would have cost is shown at list prices, so moving to a paid key can be judged beforehand.
