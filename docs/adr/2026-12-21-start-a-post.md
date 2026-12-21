# Start a post runs on plain routes, and its state stays in the browser

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §68 asks for a flow that interviews the writer, sorts pasted material into facts and writes a draft where every sentence traces to something the writer said or pasted. The assistant runtime has chat modes and run notes, but those keep their notes on the server and write through proposals the runtime admits.

## Decision
- The flow is five plain `POST /admin/ai/start/*` routes (facts, question, outlines, section, promise) modelled on `/admin/ai/split`: one model call, a deterministic judge, one retry, a usage record against the Rewrite feature.
- The trace rule is code, not a prompt: `domain::start_post` scrubs secrets before any call, locates every fact's quote in its source, and rejects numbers and `code` spans not present in the cited quotes. A refused sentence becomes a `TODO: you` line.
- Flow state (material, answers, facts, outline, section states) is stored only in the browser, per draft. The draft's metadata keeps the post kind and promise (`postKind`, `promise`), so no migration.
- The panel is a conditional right tab that exists only while the flow is open, driven by a reducer in `lib/editor/startPost/flow.ts`.

## Why
Material can hold secrets and logs, so it should not be stored on the server. Plain routes keep the judge in Rust where it is table-tested with a scripted model, and avoid threading a draft's whole material through a run's notes. A chat mode for the interview can still be added later over the same routes. Rejected: a skill and chat mode now (more moving parts for a flow that is a fixed five steps), and a daily cap (the app has only a monthly one).
