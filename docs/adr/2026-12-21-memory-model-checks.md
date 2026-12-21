# Two memory checks need a model, run only when the owner asks, and count only with quotes that are really there

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §5 and §54 want the assistant to propose memories (the owner approves or rejects) and the Clean up wizard to find notes that
contradict a newer one or that the style sheet already says. Neither can be decided by rules: whether two notes ask for opposite
things, or whether a sentence is a lasting preference, is judgement. The plan also says nothing is removed on its own and a memory
sourced from loose text must never become active unreviewed.

## Decision
- `infra/agent/memory_judge.rs`, generic over the `TextModel` port (tests use scripted fakes; production is a `MeteredModel` of the
  opt-in `agent` feature, so the owner's switch and the daily cap both apply).
- **Proposals.** `POST /admin/agent/memories/suggest` reads the finished conversation turns since the last run (at most 30, 1,000
  characters each; the position is kept in `site_settings` `agent_memory_suggested_until` and moves only when the model answered),
  asks for at most three lasting preferences, each with words copied from one message. A note counts only when its quote is really in a
  message (ignoring case and spacing, at least 8 characters) and it passes `memory::clean`; the quote names the run kept as
  `source_run`. A text already held in any state, trashed or rejected included, is not proposed again. Rows are `state = 'proposed'`:
  never recalled until Approve. Only the owner's own messages are read, never tool output or pages.
- **Seeding (plan §48).** `POST /admin/agent/memories/seed` is the same run over the owner's published posts (`origin = 'owner'`, so sample content is never read): the latest 12 not read before (`site_settings` `agent_memory_seeded_until`), 2,500 characters of each, at most eight habits of their writing, each with a quote that must be in a post. Every proposal stores its `origin` (migration `memory_origin`, a nullable text: `You said: “…”` or `“…” in <post title>`) and the Memory page shows it under the note, so Approve is made knowing why the note exists.
- **Conflicts.** `POST /admin/agent/memories/conflicts` takes pairs of approved notes of one scope and one embedding model whose
  cosine is from 0.55 up to the 0.92 duplicate threshold (at most 12, most alike first) and asks a judge in a fresh context, seeing
  only the two notes: `contradicts`, `a_covered_by_b`, or `unrelated`. A contradiction needs a quote from each note, a cover a quote
  from the covering note; a quote not in its note, or an answer that is not understood, counts as nothing. The older note is the
  older by `created_at`. "Superseded" is reported only when the covered note is not pinned and the covering one is: the plan's
  2 KB style sheet is not built, so pinned notes (always shown to the assistant) stand in for it.
- Both routes are the owner's buttons, rate limited to 4 a minute, and answer `{available: false}` without a model. Nothing is
  trashed or kept by them; an accepted removal is an ordinary move to the Trash.

## Why
- A button, not a background job: a spend the owner did not start is the thing they asked never to see (sane defaults, memory
  consults only for major decisions).
- The quote guard is the same one the contradiction check for posts uses: the model's claim is only as good as words anyone can
  find in the notes, so a hallucinated "conflict" cannot send the owner to trash a good note.
- Rejected: asking the judge about every pair of notes (cost grows with the square of the notes; embedding similarity already picks
  the pairs worth asking); a pair cache (a later change, once the thresholds are measured on real notes); proposing from tool
  output or run results (untrusted text is exactly how a poisoned memory would arrive).
- The 0.55 floor is a guess, not measured; the ceiling reuses the duplicate threshold.
