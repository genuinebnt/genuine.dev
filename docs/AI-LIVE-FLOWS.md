# Live AI flows (standing checklist)

Unit tests with a fake model cannot show that an AI feature works for the owner. Before an AI change merges, run every
entry point below through the real UI, against a real provider, on a **long** draft (about 1,500 words with code).
Nothing here runs in CI: it spends provider money. Record what was run in the PR.

## What was missed before (2026-12-19)

| Symptom the owner saw | Real cause | Why tests missed it |
|---|---|---|
| "instruction must be at most 4000 characters" on opening any post | The cover picker sent all 349 cover options (33,000 characters) as the *instruction*, on every editor open | Tests used short instructions; the cover call only runs in the browser |
| Settings "Test" button failed with a 502 on Gemini | The test asked for 4 tokens and Gemini 3 spends them on thinking before it writes a word | The fake model has no thinking |
| "AI took too long" with no cause | Cloudflare answers 524 after 100 s of silence, and the editor can only guess | No test crossed a gateway |
| Titles, summary, tags and tighten failed on long posts (found by reading the limits, then checked live on 47k characters) | The draft sent as background was refused above 20,000 characters | Tests used 12,000-character drafts |
| "prompt must be at most 4000 characters" in the assistant chat | A pasted section is longer than the limit | Tests sent one-line prompts |

## Run it

1. `service postgresql start`, create a throwaway database, start the backend with `DATABASE_URL`, `ADMIN_PASSWORD`,
   `RENDER_WASM_PATH` and the provider key **inline in the command's environment** (never in a file).
2. Set the provider in Settings > AI (or `PUT /api/admin/ai/settings`), switch every feature on, and check
   `POST /api/admin/ai/test` answers 200.
3. Save a long draft (`POST /api/admin/docs`), start `next dev -p 3107` with `API_INTERNAL_URL`.
4. `BASE=http://localhost:3107 PASSPHRASE=... SLUG=<long draft> POST_SLUG=<published post> node frontend/parity/live/ai-flows.mjs`
   (`NODE_PATH=$(npm root -g)`, `CHROMIUM_PATH=/opt/pw-browsers/chromium`). Use `localhost`, not `127.0.0.1`: `next dev`
   blocks its scripts for another origin and the page never hydrates.

## Entry points the script drives

- [x] Editor open on a long draft (the cover picker asks the AI by itself)
- [x] AI tab, by stage: Title and hook lab, Suggest an outline, Continue writing (Draft), Tighten this section (Revise), Suggest links, TL;DR (Publish)
- [x] ⌘K Ask: the assistant answers (agent run), earlier conversations listed (2026-12-19)
- [x] AI tab: Review the whole draft (every section read, one finding accepted into the draft, then undone; 2026-12-19)
- [x] Assistant page: ask it to change a draft passage; the Allow card shows a word diff, the draft is unchanged until Allow, then saved; the What changed list offers Undo (words back in the draft) and Redo (needs a draft with a unique sentence: EDIT_QUOTE, EDIT_REPLACEMENT)
- [x] Assistant page: ask it to add an idea; the Allow card is the press, the lane has it after Allow, and the What changed list's Undo removes it and Redo puts it back (2026-12-20)
- [x] Assistant page: define a glossary term and set a redirect; each Allow card is the press, Undo takes it back and Redo puts it back (2026-12-20)
- [x] AI tab: Check metadata opens one card (description, tags, alt text, search preview); a suggestion is accepted (2026-12-20)
- [x] Assistant page: rename a tag; Allow card is the press, Undo restores every post and alias, Redo renames again (2026-12-20)
- [x] Assistant page: start a series, then choose its parts; each Allow card is the press, Undo and Redo check the Library (2026-12-20)
- [x] Assistant page: add a change note to a published post, set its social card, open a review link; each Allow card is the press, Undo and Redo checked against the admin routes (2026-12-20)
- [x] Assistant page: change the writing goal, the code font and add a dictionary word; each Allow card is the press, Undo and Redo checked against the admin routes (2026-12-20)
- [x] Assistant page: two changes in one run, Undo run takes both back (2026-12-20)
- [x] Assistant page: delete a glossary term, schedule a draft, delete a draft; each Allow card is the press, Undo and Redo checked (2026-12-20)
- [x] Assistant page: approve a guestbook note, delete a guestbook note, delete a comment, close a review link; Allow, Undo and Redo checked (2026-12-20; the free key needs spacing between steps)
- [x] Assistant page: a test mail with no sender set is refused before any card (2026-12-20)
- [ ] Assistant page: run the content backup, Allow, no Undo offered (step written; the free key was rate limited when it ran, the journal and Undo refusal are covered by `assistant_undo`)
- [ ] Assistant page: remove a change note (step written; the free key was rate limited for 4 minutes when it ran, the same journal path is covered by `assistant_undo` and `moderation_restore`)
- [x] Assistant page: with "turn on and tell me" on, a setting is applied with no card and Undo takes it back (2026-12-20; the settings panel has no sideways overflow at 390 px)
- [x] Inbox: a change left waiting is listed and Accept applies it (2026-12-20)
- [x] Assistant page: copy a post into a draft, turn an idea into a draft, start a series from a template; Allow, Undo (draft removed, idea back on the lane), Redo (2026-12-20)
- [x] Review: a misspelt directive name comes back with its fix, no model call (2026-12-20)
- [x] Selection tooltip: Shorten (a word-level diff, then Tweak and Reject), Ask and Make block (both end in the block composer card)
- [x] Slash menu: `/ai <sentence>` ends in the composer card
- [x] Assistant page: a short question, then a 9,000-character paste
- [x] Floating panel
- [x] Guest helper (Companion) asking about a post

Not driven yet, run by hand when touched: the `/ai` slash actions and `/ai <sentence>`, From notes, alt text, Make block,
the Settings > AI page itself, the restart-resume path (`kill -9` the backend mid-run, restart, the run finishes and its
turn is recorded: done 2026-12-19, resumes = 1).

## Editor tools, run live 2026-12-22

A free Gemini key (`gemini-3.5-flash-lite`), "Send only the selected block" on, a 250-word sample draft about fsync with a
doubled word, an unlinked claim and a wrong statement planted in it.

| Tool | What came back | Fixed because of it |
|---|---|---|
| Rewrite, Shorten, Expand, Fix tone | 1 to 8 s, once 28 s on the free tier; links, code and bold kept | |
| Suggest (3 versions) | three real alternatives, 1 call | versions showed backticks as text, and the card opened below the window |
| Continue writing | 2 to 8 s; joins mid-sentence | double spaces at the join |
| `/ai <sentence>` | the table that was asked for, 15 s | Enter ran the first listed action instead of the sentence |
| Transition, Clarity pass, Style pass | one good bridge; one fix each | |
| Cut to N | 4 cuts, 56 words | |
| Title and hook lab | 5 titles, 5 openings, 3 s | a 503 showed the provider's raw JSON |
| Reader questions | one good question per section | |
| Define | right for a real term, nonsense for a stop word | the card said it had read the draft when it had not |
| Explain the command | every flag | `-x -z -v -f` were dropped for a command that writes `-xzvf` |
| Complexity note, Regex explainer | right, and the regex examples were run | two equal parts of an expression shared a React key |
| Check against my other posts | nothing for 1.8 ms against 7 ms in the same sentence | one figure in common hid the one that differed |
| Check metadata, Check claims | 4 suggestions; 5 claims without a source (no model) | |
| Review the whole draft | caught the wrong statement about Postgres; missed "and and" | |
| Newcomer, AI reader | 6 and 1 sensible findings | |

The small model misses doubled words and figures that disagree inside one draft; the grammar check underlines the first.

## Mocked runs and live runs

A change is only "live" when a real provider answered. Without a key (the cloud sandbox has none) two stand-ins are used,
and each says what it proves and what it cannot.

| Stand-in | How | Proves | Cannot show |
|---|---|---|---|
| Browser, mocked model | Playwright routes `**/api/admin/ai/availability` (every feature `ready`) and `**/api/admin/ai/compose` (answers `{markdown, diagnostics, repaired}` in the shape the card asks for, after a short delay); the lookup route is mocked the same way when a tool reads it | The card opens, the model's answer is parsed and checked, a bad part is dropped, the document changes once and Undo puts it back, and the layout | Whether a real model answers in the asked shape, how long it takes, what it costs |
| Backend, scripted model | `agent_testkit::ScriptedModel` driven by the real `Runtime` over the real contracts (`AgentDomains::owner_roster`), against Postgres: `tests/assistant_grammar_check.rs` | The tool is reachable from the owner's roster, its result reaches the model's next request, the run ends Done | What a real model decides to call, or says about the result |

The switch is the provider in Settings > AI: with a key and a feature on, the editor and the assistant call the model;
with none (or a feature off, or over its cap) the model is not available and callers fall back to rules or say so. A mock never replaces a live run in a tick: say "mocked model"
in the note, as the plan's ticks do.

### Flows never run live (mock only, 2026-12-21)

Each needs a pass with a real key before its box is called done in the live column above.

- Code tools: Error decoder; Types to diagram (no model: parsed by hand), Version stamp (no model: package lookup).
- TL;DR and Consistency.
- "Rewrite to my voice" from the voice-drift check (Checks tab).
- `grammar.check` called by the assistant (scripted model only).
- Files on an assistant message (2026-12-22): a picture and a PDF with a model of each provider, a follow-up about the same
  picture, and `media.add_attached` after "put this picture in the draft".
- The microphone: `POST /admin/ai/transcribe` with a Gemini key and with an OpenAI key, a sentence with names from the glossary,
  on an iPhone (Safari and the installed app) and on a desktop.
- `pictures` on `POST /admin/ai/compose`: "Add a diagram for it" (three kinds from one paragraph, then the second look) and "Drawing from a
  photo" (a real whiteboard, a screenshot, a photo with no boxes in it). See that a fine drawing gets an empty list of problems.
- Run no model at all, so nothing to run live: missing directive arguments, "Fix N directives", the style checks and
  the voice measurement.

## Rules that came out of it

- The instruction carries the task only. Anything that grows with the site or the draft (option lists, the draft, a
  catalogue) travels as data, outside the instruction.
- Every call that waits on a model has a budget under the gateway's 100 s (`REQUEST_BUDGET`, 85 s) and says so in words.
- A "Test connection" style call must allow for thinking tokens.
