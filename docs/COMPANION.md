# Reading companion

The reading pill on a post (bottom corner, `components/ReadingTools.tsx`) is movable and opens a **Companion**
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

Drag the round button, press ← or → while it has focus, or use the two dock buttons in the panel. Only the two
bottom corners are offered: each is the strip under a rail that the rails already leave free (the right rail now
stops short too), so the pill never covers the article or a rail. The choice is kept in `localStorage`
(`genuine:companion.dock`). It slides into place with a 320 ms Web Animation (time-based; skipped under reduced
motion). Free placement and top corners were rejected: they would sit over the header, the rails or the prose.

## AI backend

- `GET /api/ai/companion` → `{state: "off" | "ready" | "paused"}`. `off` (feature off, no model key, API down) hides every AI part; `paused` (month's cap spent) shows a plain note and disables them.
- `POST /api/ai/companion` `{slug, task: ask|tldr|explain, question?, selection?, through?}` streams NDJSON lines `{"t":"text"}`, `{"t":"done"}`, `{"t":"error"}`. Refusals before the first byte are ordinary JSON errors (403 off or capped, 429 rate limit).
- **Public, so opt-in.** `AiFeature::Companion` is off until the owner switches it on in Settings → AI (`AiFeatures.enabled_opt_in`; every other feature is on unless disabled). It is the only AI endpoint without auth.
- Spend is bounded by the monthly cap (`ai_usage::admit`, calls logged under `companion`) and by per-IP limits: 8 a minute, 80 a day.
- **Privacy:** the client sends only the post's slug, the question and the selected passage. The server reads the post itself (`readable_doc`), caps it at 24 000 characters, and sends that, the question and the passage to the configured provider. Nothing else about the reader leaves. Linked notes and other posts are deliberately not sent.
- Streaming: `infra::ai::stream` wraps rig's `stream()` and yields text pieces then the usage.

## Not built

Per-post chat history, answers grounded in other posts or linked notes, server-side speech, and free placement of the pill.
