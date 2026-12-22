# Drafting from an idea is a job of its own, not one long assistant run

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
The owner wants articles, series and wiki pages written from one idea, very long if asked, with diagrams, animations and
code, and only suggestions along the way. An assistant run is one conversation with bounded turns, output and time, and
writes through cards the owner answers. A book-length piece does not fit in one, and a restart would cost the whole run.

## Decision
A drafting job (`drafting_jobs`, `drafting_parts`, `drafting_sections`) keeps the brief, the plan and the state of every
section. `JobState::on` is the only way it moves. The plan is one model call, judged by the domain before the owner sees
it. A background job then writes one section per model call into the part's draft through the same admin routes the
editor uses (`RouterPort` with a short owner token) and the same append the assistant's `docs.append_text` uses, so every
section passes the block checks and is journaled under the job's id. Undo of the run is the assistant's Undo. The owner's
yes to the plan is the one approval; publishing is not something a job can do.

The assistant starts one from chat: `drafting.offer` records the idea as a job in `asking` (tied to the run), the chat
shows the choices and the plan as a card under that run, and `drafting.suggest` passes on later asks. Both tools only
read as far as the runtime is concerned: nothing is written before the owner presses the card's button.

## Why
- One call per section keeps each answer small enough to check and to redo, lets length grow with the number of sections,
  and makes a restart, pause or limit cost one section.
- Ordinary drafts, routes and the journal mean the editor, History, Trash and Undo work on the result with nothing new.
- Rejected: a long agent run with a tool call per section (approval per write, limits on one run, hard to resume) and a
  swarm of runs writing parts at once (parts repeat each other, and the provider limits them together anyway).

## Limits
The writer has no web search of its own. Each part is read up once by the research helper before its first section
(`infra/drafting/sources.rs`, ADR 2026-12-22-web-research-in-a-separate-run), from a question made of the plan's titles, and
the findings stay with the part. A page can bend what the draft says, so the text only ever becomes a draft, and its web
links are cut down to the pages that were read. Without findings it writes from what the model knows and marks what it is
unsure of.
Charts, memory-layout and interactive blocks do not exist yet; a section can only use blocks the catalogue has.
