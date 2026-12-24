# Readers stay on their own model

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: the part of ADR 155 and ADR 209 that puts the main model behind the `fast` route

## Context
The owner wants light models for readers and serious ones for the admin, and wants the split configurable. The readers' helper already ran
on the `fast` route, but the host put the main model behind that route, so a light model that was down or used up for the day sent every
reader's question to the owner's strong model: the dearer one, whose daily limit the owner needs.

## Decision
Settings → AI has "Model for your work" and "Model for readers" (`AiSettings.model`, `fast_model`). When only one is filled in it does both
jobs: `load_settings` returns settings to work with, `load_settings_as_saved` the fields as the form left them.

`fast` has nothing behind it. Two choices are kept in `AiSettings.sharing`:

- `readers_may_use_main` (off): the readers' agent falls back on `balanced` while `fast` is unavailable. Off, readers are asked to try later.
- `small_jobs` (`readers`): who does form edits, chat summaries, voice notes, glossary drafts and the verifier's check. The readers' model
  spares the strong model's daily limit. A model chosen for the `verifier` agent by name still wins.

An owner's agent that runs on `fast` names `balanced` as its fallback in its own contract, as the verifier does, or keeps its own route behind
the model the owner picked for it. `deep` still has the main model behind it. An answer kept for readers is found by the name of the model
that answers readers, so changing the owner's model no longer throws the kept answers away.

## Why
The fallback belongs where an audience is known, not in the shared list of models, where it is not. A third model field for small jobs was
rejected: choosing between the two that exist covers it.
