# The chat interview writes through a checked tool, and its sources are the conversation's own messages

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none (adds the chat mode that ADR 2026-12-21-start-a-post left for later)

## Context
Plan §68 N1 asks for the interview as a skill and a chat mode, with answers kept as quotes and no draft sentence that lacks a source in them. The panel's interview already runs on plain routes. A chat turn is its own run, so the run notes the plan names (§63 H2) end before the next answer arrives, and older turns are summarised to fit the context.

## Decision
- `interview` is a skill in its own pack (`domains/interview`), with one read tool, `interview.write_section`. The pack also serves the panel: the question route asks under the same skill.
- `ChatMode::Interview` offers no tool that proposes a change. Each turn the model is given the skill and the owner's messages of the conversation as numbered quotes, read from `agent_thread_turns`.
- The tool reads those messages from the database itself and builds the section with `domain::start_post::assemble_section`, the rule the panel uses. The model supplies sentences and the numbers they cite, never the source text.
- The rule keeps a sentence only when its numbers, code and names are in what it cites and it shares a word or figure with it.
- Entry is the `/interview` command; the mode switch shows a fourth segment only while it is on, so board 30's three-way switch is unchanged.

## Why
The stored turns are already the owner's words, verbatim and durable, so nothing new is stored and no migration is needed. Checking in the tool keeps the guarantee in code; a prompt alone could not fail a sentence. The rule is a floor, not a reading: it cannot tell that a source's words were bent to mean something else, so the owner still accepts each section. Rejected: run notes (end with the run), a second judge in the chat path (two rules that drift), and checking the model's free prose after the fact (no citations to check it against). The tool cannot stop a model from typing prose outside it; that prose reaches no draft, since the mode proposes nothing.
