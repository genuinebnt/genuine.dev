# Thinking by what a run does

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
The assistant's model worked at the provider's default thinking. Tried on one long post, High thinking gave more and better blocks for
about twice the cost and time (docs/AI-LIVE-FLOWS.md). The owner asked whether it can be set, and whether it can be chosen by itself.

## Decision
- `AiSettings.thinking` is Low, Normal (the default: nothing is sent), High or Auto. It is for the owner's model in the assistant's runs.
- Auto asks for High once the run has loaded a skill or has called a tool that changes a document, counted since the owner's last
  message. The model stays the same.
- `RigModel::with_effort` takes the rule from the host and passes the level to the provider. A level a model does not have is left out.

## Why
- **Asking a small model how hard a question is** costs a request and time before every answer. The tools a run calls say the same for
  nothing, in any language.
- **Picking another model by itself** needs two models set up, and a change of model loses what the provider has cached of the run.
  Since 2026-12-25 the owner can choose it, and it changes at most once in an answer (ADR 2026-12-25-light-model-for-small-work).
- **High for everything** pays double for looking up a number.
