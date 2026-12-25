# The light model for small work

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: the line "Picking another model by itself" in ADR 2026-12-24-thinking-by-what-a-run-does

## Context

Ten writing jobs were done by both of the owner's models (docs/AI-LIVE-FLOWS.md, "The writing check"). The strong one did all ten. The
light one did the same seven both times, at about a sixth of the cost, and failed the same three: moving a program, a program as a
walkthrough and a whole article. The owner asked how to use this, chose "Editor and chat" on 2026-12-25 ("Ok auto card"), and asked for it
to learn from their thumbs, "since our usecases are manageable".

## Decision

- Settings > AI has "Who does your work": Your model (the default) or Auto (`ModelSharing.own_work`). Auto needs a readers' model that is
  another one than the owner's (`AiSettings::light_model`).
- **The place decides where it is clear.** An Ask on one item of a draft names the kind of block it is about or is to become.
  `writing::small_job` reads from that which kind of job it is; a program, or more than 6,000 characters, is none and goes to the strong
  model. So does everything that was not asked about one item: Start a post, a piece from an idea, splitting, reviews, something new at
  the caret.
- **A light answer that cannot be used is put right by the strong model** (`api/ai/hands.rs`): after two answers the renderer refused, one
  the editor's own checks turned back, an error, or 30 seconds without one that can be used.
- **The chat starts light and moves up once** (`agent_runtime::starts_small`): before a call that writes a program, an article or more
  than 4,000 characters, after two refused changes, after a change that was claimed and not made, or when the light model does not answer.
  The strong model is asked for that step anew, and stays to the end of the answer.
- **A kind of job can be lost.** `ai_job_votes` holds a yes or no for each thing the light model did alone: Keep and Discard in the
  editor, Allow, Refuse and the thumbs in the chat (one vote a run, and the thumb wins). Three turned down in the newest ten sends that
  kind to the strong model. Settings says so and gives it back. Votes count for 90 days, for the model that is the light one now.
- Each answer says which model it is by: the frame `answering` in the chat (contract 0.14), `by` in the composer's answer.

## Why

- **Asking a model which model is needed** costs a request before each answer, and it would be the light one that judges. Where the owner
  asks, and what the run is about to do, say it for nothing.
- **Training a model on the thumbs** needs thousands of answers and a model of one's own. A score for each of seven kinds needs ten, and
  can be read and taken back.
- **Going back to the light model later in an answer** pays twice for what the provider had cached. Moving once pays once.
- **Not measured yet.** The ten jobs were run on each model alone, not on the split, which needs a key for each. Until then it stays off.
