# Pinned answers are asked again by hand

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: none

## Context
Board 28 (M283) says "Pin any answer or saved question. It refreshes on its schedule and says when it last ran". What was built first
(ADR 147) pins one of a closed list of counts, which cost nothing to take again. An answer of the assistant costs a model call.

## Decision
- `agent_pinned_answers` names the turn that was pinned, and nothing else. The card on the admin home shows the newest finished answer
  to the same question at the same place of its conversation.
- **Ask again** on the card leaves the question in the line of waiting messages (ADR 2026-12-24-the-server-keeps-the-messages-that-wait)
  as another version of that turn, in Ask mode, with the files it had. The conversation shows it as "‹ 2 / 2 ›".
- A question is one card, whichever of its versions was pinned.
- Nothing asks by itself.

## Why
- A card that asked on a schedule would spend money while nobody looks. A question that should be asked every morning is a workflow
  (Settings, Workflows), which has a schedule, limits and a log.
- Ask mode, because nobody is in the conversation to look at a change the run might propose.
- Keeping a copy of the answer in the pin was rejected: it would be a second place for the same words, out of date after Regenerate.
- The counts and the answers stay two tables: a count is code the site runs, an answer is a turn of a conversation.

## Consequences
- The assistant does not read the pinned answers (`pins.list` gives the counts only): they are its own earlier words, and may repeat
  words from outside.
- A deleted conversation takes its cards off the home, and brings them back when it is restored.
