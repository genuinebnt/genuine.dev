# One way a model's words get into a post

- Date: 2026-12-25
- Status: ✅ accepted
- Supersedes: none

## Context

Five parts of the site ask a model to write into a post: the assistant's tools, the editor's block composer, "Start a post", "Make it visual" and the job that writes a piece from an idea. Each had its own words about what a good post is, its own limit on how much of a draft the model sees, its own check of the answer and its own idea of what to do with a bad one. What was learned from one of them did not reach the others: a fault put right in the drafting job came back in the composer. The owner asked "We keep fixing lot of editor assistant issues. Whats the fundamental issues" (2026-12-25) and said "Do recommended" to making them one.

## Decision

- `app/writing` holds what the five share. A part decides what to ask for, whose voice it is in and what shape the answer has. Nothing else about writing is written down outside the module.
- `rules`: what every writing model is told. The table "which block shows what" is one file, `figures.md`, which the assistant's skill `article-blocks` includes.
- `shown`: how much of a draft goes along, and how it is shortened: its start, every heading of what is left out, and its end. Nothing is refused or cut without a word for being long.
- `tidy`: slips with one right reading are put right in every text a model gives, before it is judged.
- `judge`: what is wrong with an answer, always as what it adds to the draft that was there. A block that does not render or a thing a proposal may not hold is a fault; a fault the draft already had is not held against the answer.
- `rounds`: a refused answer is asked for again with the reason, three times at most. Then the best of what came is used, or the reason is told to the owner.
- The owner's style sheet goes to all of them (`infra/agent/style_sheet::for_writing`).
- The check of ten real jobs (`frontend/parity/live/writing-check.mjs`) runs when `src/app/writing` changes.

## Why

- The assistant's own tools were kept rather than having the composer and the others become runs of the assistant. A run costs its tools, its history and several steps for what is one question.
- The module is a set of functions, not a trait with five implementations: the parts differ in what they ask for, and that is the part that stays with them.
- The answer is judged by the change it makes, not alone, because an old post with a broken block would otherwise refuse every edit.
