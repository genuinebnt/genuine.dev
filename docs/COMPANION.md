# Reading companion

The reading pill on a post (`components/ReadingTools.tsx`, bottom left by default) is movable and opens a **Companion**
panel: progress, section jump, AI helpers, and reader tools. Built 2026-11-02 (ADR-086).

## What it does

| Part | Needs AI | Notes |
|---|---|---|
| Progress and time left | no | Same figures as the header bar and the contents rail. |
| Section jump | no | Custom list; marks sections read and the current one. |
| Ask about this post | yes | Streamed answer; the model cites `[§ Heading]`, shown as links that jump to the section. A citation naming a heading the post lacks stays plain text. |
| TL;DR so far | yes | Summarises up to the end of the section the reader is in. |
| Explain selection | yes | Works on the passage the reader selected in the article (kept after the browser drops the selection). |
| Define | no | Glossary terms inside the selection, from `/api/glossary`. |
| Highlight / Add a note | no | Same local highlights as the selection bubble (`lib/highlights.ts`). |
| Listen | no | Browser speech synthesis from the current section; hidden when the browser has none. |
| Focus timer | no | Starts and pauses the header timer (`lib/focusTimer.ts`). |
| Next in the series | no | `series_next` of the post. |

## Moving the pill

The pill can go anywhere in the window (ADR-113). Drag the round button with a mouse, pen or finger, or press the
arrow keys while it has focus (16 px a step, 64 px with Shift). Home, the Reset button in the Aa panel and the one
in the Companion's header put it back in its default corner. The position is kept per browser in `localStorage`
(`genuine:companion.place`) as a share of the free range, so a window of another size keeps it in the same relative
place and never off screen; it is clamped below the header and 8 px from every edge. Resetting glides back over
320 ms (a Web Animation, a duration rather than frames, so it is the same at 60, 120 and 144 Hz; skipped under
reduced motion).

The bar and the open panel are arranged on every move, resize and open (`arrange` in `lib/companion/placement.ts`,
applied by `usePlacement` as `--bar-*` and `--pnl-*` on the wrapper): the bar opens beside the pill on the side
with room, or stacked above or below it where neither side has (a phone, a pill mid-screen); the panel opens above
or below, slides sideways to stay in view and scrolls inside the room that is left. Logic is pure and tested
(`placement.test.ts`); the browser check is `smoke/run.mjs` ("the reading panel keeps every row inside itself…").

## AI backend

- `GET /api/agent/guest/status` → `{state: "off" | "ready" | "paused"}`. `off` (feature off, no model key, API down) hides every AI part; `paused` (month's cap spent) shows a plain note and disables them.
- `POST /api/agent/guest/ask` `{slug, task: ask|tldr|explain, question?, selection?, through?}` (the guest helper; the old `/api/ai/companion` is gone, AGENT-PLAN §62 B6) streams NDJSON lines `{"t":"text"}`, `{"t":"done"}`, `{"t":"error"}`. Refusals before the first byte are ordinary JSON errors (403 off or capped, 429 rate limit).
- **Public, so opt-in.** `AiFeature::Companion` is off until the owner switches it on in Settings → AI (`AiFeatures.enabled_opt_in`; every other feature is on unless disabled). It is the only AI endpoint without auth.
- Spend is bounded by the monthly cap (`ai_usage::admit`, calls logged under `companion`) and by per-IP limits: 8 a minute, 80 a day.
- **Privacy:** the client sends only the post's slug, the question and the selected passage. The server reads the post itself (`readable_doc`), caps it at 24 000 characters, and sends that, the question and the passage to the configured provider. Nothing else about the reader leaves. Linked notes and other posts are deliberately not sent.
- Streaming: `infra::ai::stream` wraps rig's `stream()` and yields text pieces then the usage.

## Not built

Per-post chat history, answers grounded in other posts or linked notes, and server-side speech.
