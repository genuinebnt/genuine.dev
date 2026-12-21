# Changelog — genuine.dev

<!-- frozen-note -->
**Frozen archive: everything up to 2026-12-21.** Newer entries are one file each in
[`changelog/`](changelog/README.md) (`python3 scripts/entries.py build-changelog` assembles the whole log, newest
first). Do not add entries here.
<!-- /frozen-note -->

Dated timeline of everything added to the project. Newest first.
Format: each entry is `what` (+ `why` when not obvious). Planning artifacts and
code changes both go here so the history is complete.

## 2026-12-21 — The assistant can check packages, advisories and prose (plan §61; ADR-213)
- New `lookup` contract with two T0 read tools. `lookup.package` (crates.io and the npm registry): newest stable or asked-for release, yanked, oldest Rust needed, deprecated, engines, licence, docs link. `lookup.advisories` (OSV.dev): known advisories for one release with id, fixing releases and link; an empty answer says "no advisory listed", never "safe".
- Fixed hosts through the references' hardened client (no redirects, size cap, timeout); names and versions validated; answers kept 24 h and 1 h; the result is marked outside text.
- New `grammar.check` T0 read in the `grammar` contract: Harper with the owner's dictionary and rules on a passage (at most 20 000 characters), each issue with its exact quote and fix, so a wording fix can be proposed with `docs.replace_text`.
- The assistant's prompt names the three tools; the admin roster has 66 tools.
- Not done: `paper.lookup`, `browser.support`, `docs.lookup`, `asm.view`, `rust.check`, `bench.run`, `search.queries`. Ticked nothing: no live run yet (plan §0).

## 2026-12-21 — Ideas, glossary terms and redirects are journaled in their own transaction (AGENT-PLAN §56, §60; ADR-211)
- `ideas.add/update/delete`, `glossary.add/update/delete` and `redirects.set/delete` (and their Undo and Redo) now write the assistant's journal row in the same transaction as the change: the routes take the shared `JournalNote` (`Noted<T>`), the repositories (`PgIdeaRepository`, `PgGlossary`, `PgRedirectRepository`) end their transaction with `journal::commit_noted`. A change whose row cannot be written is not made, and a second Undo press finds the row claimed and writes nothing.
- The note travels under `journal`, not `note` (an idea has a `note` of its own); a `DELETE` carries it in a body. A new idea or term takes the id the tool chose (`id` on the create body) so the row can name it; a removed one is put back under the id it had, so Redo no longer moves a chain to a new id. `ChangeNote::TakenBack` also carries the thing's new address (`target`) for the series rename coming next.
- `records::reverse_noted` and `records::made_note_for` are the shared pieces; `records::reverse` and `journaled` stay for the records whose routes do not take a note yet (series, saved views, media, moderation).
- Tests: real-repository tests that a change and its row stand or fall together, a missing target leaves no row, a second Undo is refused (`tests/assistant_save_note.rs`); the tool tests' fakes call `support::save_note`.
## 2026-12-21 — Directive registry: fallbacks, typed arguments, manifest, block schema, describe_directive (AGENT-PLAN §34.0, W19, W9 part, lane H)
- Each `render::catalogue` entry now carries `since`, `fallback`, typed `args` (word, number, quoted, choice, flag; required or not), an `a11y` note and `animates`. New `catalogue::manifest` writes them all to `frontend/lib/editor/directives.generated.json`; a test fails when it is stale (`UPDATE_GENERATED=1 cargo test -p genuine-render catalogue`).
- `render::fallback::plain_markdown` writes every directive as plain Markdown with no `:::` left: a callout as a labelled quote, tabs as sequential headings, a figure as one italic line from its caption, `<title>` and `<desc>`, mermaid and math as fences, line lists as bullets, a matrix as its table. Exposed to the editor as the WASM `plain_markdown`. Feeds and the `.md` export now use it (the owner's rule: sane defaults, so no site markup or raw `:::` reaches a reader): RSS, Atom and JSON Feed carry the plain fallback rendered to HTML for a post that uses blocks (a post with none keeps its stored HTML), and `/writing/<slug>.md` and "Copy post as Markdown" give the plain text. Before, feeds embedded the site's block markup without its CSS and the `.md` kept the `:::` source.
- `catalogue::block_schema` is a JSON Schema `oneOf` with one case per content directive and exactly its arguments; `block_markdown` turns a schema-valid `{directive, args, body}` into the block and refuses an invented argument, a value outside a choice or a block that does not close. Not yet wired to a model route.
- Assistant tool `editor.describe_directive` (read): the registry's entry for one block, or the list of names for an unknown one.
- The Insert and slash menus take their text from the registry's examples (the hand-copied sources are gone; the cards example had drifted) and list any content directive with no drawn entry (Icon cards was missing).
## 2026-12-21 — Workflows: steps, triggers, dry run and starters (plan §45; ADR-206, migration 0108)
## 2026-12-21 — Extra models: other providers and tiers beside the main one (plan §69, ADR-209)
- `GET`/`PUT /admin/ai/models` keep a list of extra models (provider, tier, key, optional name; Anthropic needs no name). They become routes next to `balanced` and `fast`, plus a `deep` route; each tier route has the main model behind it, a model named directly has none. Their keys are scrubbed from tool results. With none set nothing changes. New plan section §69 for the panel and swarm size.

## 2026-12-21 — Assistant capacity: run classes, memory budget, model-call limit, typing pause, stall monitor, Capacity page (plan §37, §57, §23; board 23; ADR-207b)
- **Run classes.** The hub admits a run by class (`interactive`, `edit`, `check`, `background`): a cap per class and one slot only interactive may take, so a routine can never use the last slot. A refusal says why (`Full` or `Memory`) and the API answers 429 with `Retry-After` (`ApiError::AssistantBusy`). Consumers: the owner's chat and guests are interactive, routines (workflows) background (a resumed routine goes on as background: `run_index::unfinished` now says whether a workflow slot owns the run), a research helper interactive because its parent waits for it. Measured (B12): with one cap of four, 4 background runs refused **20 of 20** interactive launches; now 32 background launches take 1 slot and **0 of 20** interactive launches are refused.
- **Background holds still while the owner types.** `OwnerActivity` pauses a background run at its next model call (a step boundary, nothing is cancelled) until the owner has been quiet for 4 s, at most 120 s (aging). The draft editor reports typing at most every 2 s and only while a run is going (`POST /api/admin/agent/typing`, `lib/agent/typing.ts`).
- **Memory budget.** The hub counts the bytes of every live and just-ended run's frames (owner 64 MB, guests 32 MB, a live run counted at no less than 512 KB) and refuses a launch that would pass it. B15: 32 runs of 0.59 MB each grew resident memory by 18.8 MB, the hub counted 18.0 MB; under an 8 MB budget 16 of 32 are admitted and resident growth is 9.3 MB (was 18.8 MB, all admitted).
- **Model-call limit.** `Limited` wraps every run's model: calls in flight share an adaptive limit (start 4, max 8, +1 after as many good calls as the limit, halved on a provider slow-down, once per 5 s); the classes the owner does not wait on leave one slot free and never go ahead of a waiting owner call; a call that waits 30 s is refused as rate limited, which the run already waits out.
- **Event-loop stall** (B14): `StallMonitor` records how late a 10 ms sleep wakes; worst 0.19 to 0.59 ms under 32 streaming runs on 2 workers (limit 1 ms), 0.26 to 0.37 ms idle on this shared box.
- **Start delay**: `ChunkSink::model_requested` marks the moment the first model request leaves; the hub keeps the last 256 per class and shows the p99.
- **Capacity page.** Settings, AI, Capacity (`CapacityPanel`, `GET /api/admin/agent/capacity`, read from memory, polled every 5 s while visible): runs by class, start delay against 50 ms, run memory, stall, class bars, model-call limit, recent decisions (refusals, typing pauses, limit changes). Not on the page: the CPU-pool row and the cache-hit line of the board, which have no source (no CPU pool, no answer cache yet). Whole-host stats stay where they were (Analytics, system metrics).
- `benches/capacity.rs` (B12, B14, B15) exits 1 past its gates; figures in `docs/perf/agent-capacity.md`.
- Not built, with reasons: `CpuPool` (nothing in the agent path is CPU-heavy: reducer 0.55 µs an event), weighted fair queue and cancelling running background runs (refusing plus the reserved slot covers today's load), B13/B16 and the allocator comparison, per-provider limits (one provider is configured at a time), group commit.
## 2026-12-21 — Workflows: steps, triggers, dry run and starters (plan §45; ADR-208, migration 0109)
- `agent-workflow`: new steps `check` (a read-only question put to the site's data, no model), `wait` (durable timer up to 7 days), `branch` (over numbers a check found, both arms written out), `map` (over a check's list, with a required cap of 20), `retry` (2 to 3 tries, doubling pause) and `prepare` (fills the schedule or publish dialog; the press is the owner's). New triggers: idle (a draft quiet for N days, once per quiet spell), state (a check's question turning from false to true) and chained (after another workflow, 2 hops, cycle check on save). A pure next-step reducer (`Progress`, `next`, `advance`) drives real runs, runs woken from a timer and dry runs. 59 unit tests, including that no step kind names a tool or an action.
- Dry run: `POST /admin/agent/workflows/dry-run` follows a definition against what earlier runs recorded (`agent_workflow_step_runs`), runs the read-only checks for real, and shows the steps, their inputs, the branch taken, the cost on this path and on the dearest path (a guess is flagged when a step never ran). The schedule editor shows "Cost estimate per run" from it; Settings → Workflows has a Dry run button on each routine and in the editor.
- Host: `wait` stores the run (`agent_workflow_timers`, slot state `sleeping`) and the worker wakes it on the version it began with; a sleeping run counts as running for the overlap rule and switching a routine off stops it. Idle, state and chained slots are made by the same worker. Each step of a run is recorded with its answer and cost. A `prepare` step leaves a notice that opens the document in the editor with the dialog open (`?prepare=schedule` or `publish`, removed from the address once used).
- Starter library (`infra/agent/workflow_starters.rs`): weekly review, after you publish, stale draft nudge, pre-publish gate, comments triage, ops digest; a "Start from a template" menu on Settings → Workflows fills the editor with a copy under a free name and the owner's time zone. Each passes `problems()` and dry-runs to its end; none is on until the owner saves and turns it on.
- Editor: Idle added to the trigger choice (as the board shows); steps without fields (check, wait, branch, map, retry, prepare) show as one line and are kept as they are; a new workflow whose name is taken is refused instead of overwriting.
- Migration 0109 (additive): two CHECK lists on `agent_workflow_slots` widened; tables `agent_workflow_timers`, `agent_workflow_step_runs`, `agent_workflow_state`.
- Not built: background class that yields to typing (the runtime exposes no priority class), pause all, `tool` step, versions/diff/rollback, canvas, runs calendar, `/run` and ⌘K, inbound trigger; no picker for state and chained triggers because the board shows none.

## 2026-12-21 — Checklist sync, batch 4: a tick taken back, public helper cap noted
- Taken back: "`arc-swap` for specs, policy table and kill switches" (§36), ticked in batch 2 on the strength of `DomainHandle` in `agent-domain`. Checking again, genuine.dev never calls it (the contracts are embedded and read at boot), so the line is open with a partial note. The §66 hot-reload line stays ticked but now says it is the crate's capability and the host does not call the reload yet.
- Partial note on the public helper's global cap (§23): six live visitor runs, no queue.
- Docs only; no code changed.

## 2026-12-21 — Style layer: voice drift, shared ignore list, seeded dictionary, whole-post summary (lane F, AGENT-PLAN §65.2 G1–G5)
- Settings → AI → Your voice: choose published posts, the browser measures sentence length, grade (with their spread across paragraphs), first-person and hedge rates and keeps only those numbers and the post addresses (`lib/editor/voice.ts`). The "Drift from my voice" switch (off by default) needs three posts and twenty measured paragraphs.
- A paragraph more than two spreads from the author's usual is a `Drifts from your voice` note in Checks with "✦ rewrite it" (W1 diff aimed at the usual sentence length and grade); `lib/editor/voiceDrift.ts` maps it back to its block.
- Checks → Writing style gains the drift row and a "Whole-post style pass" row (flagged sentences that would go to the model, Run); a `Writing style` summary note joins the report and the publish checklist (G5, feeds the W7 review).
- G3: one `ignoreIdAt` for Harper's underlines, the style underlines and the model passes; G4: tests for the code-aware skips through real prose extraction; the glossary's spellings win in the consistency rule and Harper's dictionary is seeded from glossary terms (and splits tags, topics and terms into their words).
- `readability.fleschKincaid` exposes the unrounded grade for paragraphs; `readingGrade` is unchanged.

## 2026-12-21 — Checklist sync, batch 3: two more lines ticked, notes on the earliest sections
- Ticked: the untrusted-context rule on the new write tools (A6), and argument types with structured validation errors (§25).
- Partial notes on the §2 read and propose tools, the skill checks (§3), past-run search (§5) and the reference reading for ADR-110 (§4), which is still marked "proposed" in the decision log.
- Docs only; no code changed.

## 2026-12-21 — Agent plan §68 gains N15: generate images (P6, off by default)
- AGENT-PLAN §68 N15 (not built) and the §28 scoped-out row updated: the owner asked for generated images beside code, SVG, animation and text. Planned with a second provider behind a switch, a daily cap, stored prompt and a generated label; vector and the cover catalogue stay first.

## 2026-12-21 — Agent plan §68 gains N14: every directive carries its own AI menu from the registry
- AGENT-PLAN §68 N14 (not built): each registry entry declares its AI actions (improve inside, add or reorder parts, convert, fix arguments, explain), shown on the block itself. Why: the owner asked whether AI can help with any `:::` directive in edit mode; selection actions cover it generically, but part-level edits (H5) and the W2 SVG, list and table items are still open and had no common home.

## 2026-12-21 — Agent plan §68: start a post, and the checks a careful technical reader makes
- AGENT-PLAN gains §68 (thirteen features N1 to N13 with a checklist, nothing built): interview mode, raw material to first draft, reading a source into research notes, post-kind recipes with a done meter, a promise check, prose-versus-code consistency, cut to N words, series continuity, a pick-up brief, an assumed-knowledge list, two outline shapes, a guided edit in passes and reader questions that become answers. Why: the owner asked what is missing for writing high-quality articles faster; the plan covered rewrite, review and publish well but not the blank-page start. N1, N2, N4 and N5 are the "Start a post" flow, to build first (board first). §29 gets matching lines under P2, P3 and P5.

## 2026-12-21 — ⌘K: typed modes, settings by value, publishing by typing, pins, phone sheet (board 45)
- `@` lists series, `/` lists Settings (owner), `!` sends the rest as a question to the assistant (owner); each shows what it read under the box. `parseIntent` takes `owner` so readers type `/` and `!` as plain text.
- Settings rows show what the section holds now (`lib/admin/settingsFacts.ts`, moved out of the Settings rail and shared) and match it: "comments off" finds Analytics and comments. Asked when the owner opens the palette, again once a minute old.
- `publish`, `unpublish` and `schedule <title> friday 9am` (also tomorrow, in 3 days, in 2 hours) put the matching posts under a Publishing group above the results; the same request and Undo toast as the Library (`lib/search/lifecycle.ts`).
- Pins: a star on every document and command row, ⌘D on the selected row; Pinned heads the opening list. Kept in this browser (`lib/search/pins.ts`).
- Phone: the palette is the bottom sheet (78% of the visible height, on the keyboard, grip pulled down closes, same `shouldClose` as the assistant sheet). Drawn in `docs/redesign/Refresh45-Search-more.dc.html` first.

## 2026-12-21 — Checklist sync, batch 2: §31 to §66 of the agent plan ticked against the code
- Lane S pass over the later sections of `docs/AGENT-PLAN.md`. Ticked (7): `arc-swap` for the live domain, `documents.version` (built as the `updated_at` version, no migration; ADR-172c), the conversation migration and old-chat removal, ⌘K Ask as a thread, the worker lease with drain and auto-resume, and hot reload of a contract (§66).
- Eight lines that are only partly built got a dated "partial, not ticked" note naming what exists and what is missing (kill switches, revision provenance, text-quote anchors, the panel shell, stream events, the tool-result seam, skill format, `grammar.check`, the CI half of the host wiring).
- Docs only; no code changed.

## 2026-12-21 — Checklist sync, batch 1: §2 to §27 of the agent plan ticked against the code
- Lane S pass over `docs/AGENT-PLAN.md`: each open line was checked against the code, its tests and the changelog before it was ticked; a line that is only partly built stays open with a dated partial note naming what exists and what is missing.
- Ticked (16 lines in their own sections): the `Tool` trait and registry, the guest-roster test, `AiFeature::Agent`, the retention job, `agent_memories`, `agent_ledger`, the role type, `admit` before every model call, replayable steps and the redaction hook, `fold`, nudge then stop, parallel read tools, `ReplayModel`, persisted waiting states, the run caps and bounded channels, the scrubber on stored steps. Four §29 lines were ticked to match.
- §29 gets a status line (ticked and open counts) that is kept correct in every sync PR.
- `ARCHITECTURE.md`: ER lines for `agent_ledger` and `agent_memories`, which had no relationship in the diagram.
- Docs only; no code changed.

## 2026-12-21 — ⌘K: reader actions, focus timer, and it follows Settings → Navigation
- Reading a post: Save this post / Remove from saved, Next part and Previous part (series order from `/api/nav`), Open the reading companion. Go to: saved posts (`/writing?state=saved`).
- Start or pause the timer, Reset the timer (only while the header shows the timer).
- Areas the owner renamed (Articles, Series, Wiki) use their name, and areas switched off in Settings → Navigation are no longer offered. The palette asks `/api/navigation` and `/api/nav` once, on first open (`useSiteShape`).

## 2026-12-21 — Agent insights, part 3: analytics detectors, prepared questions, the chart chip (AGENT-PLAN §38, ADR-205)
- Nine analytics checks in `infra/insights/analytics.rs`: traffic spike (a recent day far above the median, with the source when one brings 40% of it), traffic drop (a week under half the usual, with the referrer class that fell), fading post (half the views of the four weeks before while the site held), new source (a host's first readers), best time to publish (readers read on days you do not publish), series drop-off, where readers leave a post (scroll depth, with the section they re-read), searches with no result that readers asked for as a topic, and dead addresses under `/writing` (views, no document, no redirect). Every check names its minimum data and says nothing below it; the Settings → Insights list shows them with the rest.
- A finding can carry a prepared question (`ask`, migration 0107). Cards show a ✦ button that opens the assistant with the question drafted, never sent. `insights.list` for the assistant takes `subject_kind` and `subject_id`, so it can ask what is known about one post before editing it; the owner-only list route does the same and caps a surface at three except the graph (12), calendar (4) and palette (8).
- Analytics: a chip per finding above the Visitors chart (board 38 H), with Why, Snooze, Dismiss and ✦, and a ring on the day a finding names.
- Tests: pure tables for each check (spikes, quiet blogs, young history, noise, sources), a verifier pass over every sentence, and `tests/insights_store.rs` runs every analytics query and the ask and subject filter on a real Postgres. Data audit written into the plan: newsletter opens, subscriber churn dates and per-proposal outcomes are not recorded, so those checks are not built.

## 2026-12-21 — ⌘K catches up with the app
- Settings: the palette now lists all 31 sections (it had 7). The rail's list moved to `lib/admin/settingsSections.ts` and feeds both, and a test fails when a `settings/*` page is missing from it. Only the header's six tabs show before typing.
- Go to: Library tabs (Posts, Series, Wiki, Pages, short notes), Server analytics, Comments queue, Site health, Changelog, Feeds, Status, short notes, Glossary, Guestbook and Newsletter archive. The ones the owner can switch off (Settings → Features and words) disappear with their switch (`featureIsOn`, now also used by the glossary), and renamed sections use the owner's word (Articles, TIL, Guestbook).
- Assistant (when switched on): Open the assistant, Show background jobs, Assistant inbox and Assistant memory.
## 2026-12-21 — The assistant's memory is emptied and reviewed (plan §54; ADR-212)
- The daily job in `retention.rs` now also deletes memories that have been in the Trash for 30 days (`memory_cleanup::purge_trashed`); the migration 0083 note "a purge job is not built yet" is no longer true. The embedding is a column of the row, so it goes with it.
- `memory_cleanup::review` (deterministic, nothing removed): groups memories of one scope and one embedding model that are alike (cosine at least 0.92, the pinned one or else the newest is the one to keep) and lists approved, unpinned memories not recalled for 90 days. Read through `GET /admin/agent/memories/review` and the new T0 read tool `memory.review`, so the assistant can report what it found when asked to tidy; accepting a suggestion is still the owner trashing the note. The admin roster has 62 tools.
- Not done: the Clean up wizard screen (needs a board), contradictions with a newer memory and "superseded by the style sheet" (need a model to judge), Forget by scope.

## 2026-12-21 — The assistant can search its past conversations (plan §5; ADR-206)
- New read tool `memory.search_conversations` (T0, admin only, no Allow card): plain words, "quoted phrases" and `-word`, over the questions and answers of finished turns (Postgres full-text search: a generated `search_tsv` column and a GIN index on `agent_thread_turns`, migration 0108). It returns the thread, the turn and the words around the match marked `[like this]`, and says the result is a record of what was said, not a fact about now. Stopped and failed turns are never searched.
- The memory pack now registers a read tool at T0 beside the note it proposes at T1 (`memory_pack::read_tools`); the admin roster has 61 tools.
- Not done: search by meaning over past conversations, and over run summaries or the run log.

## 2026-12-21 — The assistant recalls its memories by meaning as well as by words (plan §5, §9; ADR-203)
- Migration 0106 adds `embedding` and `embedding_model` to `agent_memories`. When an embedding provider is configured, a run's start embeds the question (only when there are more memories than are all shown) and ranks the memories by cosine similarity next to the words ranking; the two are fused with reciprocal rank fusion (`memory::fuse`, `recall_by_meaning`). The scope filter is part of every query, vectors of another model are never compared, and a failed embedding falls back to words.
- Memories without a vector are embedded in the background when a run starts (`embed_in_background`, 20 at a time); editing a memory clears its vector.
- The similarity cut-off (0.45) is a first guess, not measured on real memories, and no live provider call was made here (tests use a stand-in embedder).

## 2026-12-21 — Code tools: Types to diagram, Command and Regex explainers, Complexity note, Version stamp, Error decoder (lane F, AGENT-PLAN §64.3)
- Six registry tools now open a card in the AI tab over the code block under the caret (`CodeToolCard`; handlers `types-diagram`, `command`, `regex`, `complexity`, `version-stamp`, `error-decoder`). Board: EditorAssist "Editor · tool results".
- Types to diagram: `lib/editor/rustTypes.ts` parses Rust structs and enums by hand (no model) and draws a Mermaid class diagram; Mermaid's own `parse` lints it and gates Insert.
- Command, Regex and Complexity answer in JSON checked in `lib/editor/codeExplain.ts`: parts must be quoted from the selection, regex examples are run against the real `RegExp` (a disproved claim is dropped and named), a complexity note is Big-O and always says it is an estimate.
- Version stamp: imports found by rule, newest release read through the reference lookup, which gained `version` (crates.io `max_stable_version`, npm `version`; Rust tests in `reference_lookup.rs`).
- Error decoder: pasted or last-run error explained from the code with quotes checked; "Fix the code" reuses the W1 diff card.
- New registry check `quoted`; `tools.json` regenerated; "One registry" ticked in AGENT-PLAN §64.3.

## 2026-12-21 — Stage in editor: edits to a live post wait in the editor instead of being saved (plan §21; ADR-199)

## 2026-12-21 — Queue a message typed while the assistant works (§59 R2, ADR-203)
- `Inbound::Say` and `Event::OwnerSaid`: the owner's message is held and added at the next step boundary, never between a tool call and its result, recorded with the event so resume replays it. `POST /admin/agent/runs/{id}/say`, `sayToRun` in `lib/agent/client.ts` (the composer is not wired to it yet). Wire schema regenerated. Test: a message typed while a tool runs lands after the tool's result and reaches the model on its next step.

## 2026-12-21 — A tool result cannot change role, policy or limits (§59 R6)
- Test: a tool whose result claims a new role, policy and limits (and tells the model it may now call a forbidden tool) leaves the run's role, policy and limits as they were, and the forbidden call is still refused as data. Hook results are only data, values or text, by type, so they cannot carry any of the three. AGENT-PLAN §59 R6 ticked.

## 2026-12-21 — Stage in editor: edits to a live post wait in the editor instead of being saved (plan §21; ADR-202)
- `docs.replace_text` on a published or scheduled post saves nothing: it stages the edit (`agent_staged_edits`, migration 0105; `GET/POST /admin/docs/{slug}/staged`, `DELETE .../staged/{id}`). The editor shows each as a rewrite card when it opens the post (`useStagedEdits`); applying it and pressing Save is what puts it live. An undo never stages.
- The inbox button on such a row reads "Stage in editor" (`Waiting.stages`), answers the call and opens the editor once the edit is there.
- Not done: staged text is shown as inline Markdown only; starting another rewrite on the same block replaces the staged card.

## 2026-12-21 — Test a draft's code blocks in the sandbox: backend (AGENT-PLAN P4 W4, ADR-200)
- `CodeRunner` port (`app::ports`) with `RunnerClient` as its adapter; it folds the runner's NDJSON into one `RunReport` and maps the runner's 503 to `Busy`.
- `app::code_check`: expected output from a following `output`/`expected` fence or trailing `// Output:` / `# Output:` lines, the compare, run-twice flake detection, bounded retry on a busy sandbox, skipped blocks, and the three-round fix loop (the model's corrected block is run by the same rules before it is offered; a fourth round and a repeat of an earlier version are refused).
- Admin routes `POST /admin/code/test`, `POST /admin/code/fix`, `GET /admin/code/status` (listed in `admin_ops`, the first two not audited as changes). They run the draft's own text, so they are admin-only; the reader's `/api/run` still takes only a slug and number.
- `render::runnable_entries` (the runnable blocks of `runnable_sources` plus the fence after each); `request_for_block` in `api/run.rs` now uses the shared `run_request`.
- Tests: the rules and the loop with a scripted fake runner and model; the runner's real service router over a socket with a stand-in sandbox (busy 503, wrong secret, a panic). No real Docker sandbox ran: the runner environment is still an owner TODO. The editor side (Test all blocks, results, Checks group, report line) follows.
## 2026-12-21 — A log with a result for a call never made is refused on resume (§59 R3)
- Test: resuming a run whose log holds a tool result for a call the run never made ends in `DriverError::Replay` at that record instead of carrying on; the reducer already rejected it, nothing covered the driver's side. AGENT-PLAN §59 R3 ticked.

## 2026-12-21 — Accessibility and motion audit in the renderer (AGENT-PLAN §34 W21, lane H)
- New `render::access` (`audit`, `new_issues`): flags an image with no alt text, a figure (`:::diagram`, `:::svg`, `:::diagram-sequence`) with no caption or `<title>`, motion with no `prefers-reduced-motion` path, a loop that never ends or an animation over 5 s with no pause control (a stepper has its own), an animation that repeats faster than three a second (an error), a colour literal, and a `<text>` fill in a theme token that reads under 4.5:1 on the page in some theme (warning in the default family, a note elsewhere). The theme table is copied from `_tokens.scss` and a test reads the stylesheet and fails on drift.
- It runs with every render (`RenderOut.access`) and through a new WASM export `access_issues`, so the Checks tab (media group, "go to" opens the line in the Markdown view), the composer card and Make it visual are held to one rule set. The TypeScript `lib/editor/audit.ts` and its tests are deleted; the Rust tests replace them. Heading order and vague link text stay with the Checks, which read the document.
- Rebuild the editor WASM. Not built: axe in a browser pass (W20), fixes that add the media query by themselves.
## 2026-12-21 — A forged token on the visitors' route is just a visitor (§42)
- Test: `/api/agent/guest/ask` answers a forged or unsigned token exactly as it answers no token (the token is never read), closing the last open part of the edge-mapping item in AGENT-PLAN §42.

## 2026-12-21 — Library topic markers match Articles
- The Library list, board and calendar list now draw a post's topic with `TopicPill` (the one topic marker, board 42 M449) and the topic's name from its record, the same as the Articles list; they used the old bare `k-tp` dot and key. `useTopicLooks` (`lib/useTopicLooks.ts`) holds the one cached topics fetch, now shared with the calendar hover preview.
- Library table Topic column 112 → 132 px so the pill fits.

## 2026-12-21 — The audit log names the assistant's run in its detail (§39)
- A change the assistant makes for the owner now carries `detail.run` (its run id) as well as "via assistant run" in the actor, so the log entry can be followed to the run's own log (`infra/audit.rs`). Documents saved by the assistant were already logged; nothing new is audited.

## 2026-12-21 — Fix the "Needs a look" strip layout (board 38 F)

- The admin home strip is one row again: label, then each item as dot, headline, action button and its icon buttons together. The old grid capped items at 420 px and parked the controls under the headline, which left the snooze and dismiss buttons floating mid-strip. The superseded grid rules are deleted.
## 2026-12-21 — Pack switches on the Packs and agents screen (agent runtime, ADR-198)
- Each pack that holds no agent has a switch (Settings → Packs and agents). Off takes its tools away from the owner's assistant from the next run and tells the model which packs are off; visitors' assistant is not affected. `POST /api/admin/agent/packs/{name}/switch`, kept in `site_settings.agent_packs_off` and read back at boot. The assistant and reader packs (they hold the agents) cannot be switched.
- Tests: `tests/agent_pack_switches.rs` (off removes the tools, the choice survives a restart, an agent-holding or unknown pack is refused).

## 2026-12-21 — Floating assistant pane, editor AI pop-out and wide inspector, page text for the assistant (ADR-204)
- The assistant floats over the page by default instead of sitting in a side column. One `FloatingFrame` (`components/ui/`) moves by its header, resizes from every edge and corner, expands and shrinks (double-click the header, ⤢), and offers Corner, Column, Left column, Wide and Focus layouts from a Layouts menu with small drawings; arrow keys move it, Alt with arrows resizes, Home resets. It remembers its place for each kind of page (editor, Library, Settings …) and starts a new kind where it was last left. "Dock beside the page", or dropping it on the right edge, still gives the old column.
- A Wide or Focus pane shows the conversation history beside the chat instead of over it (container query at 720px); choosing those layouts opens it.
- Editor: the right panel has two new widths (560 and 720, a ⤢ button widens it) and the left panel hides itself when the page would keep less than 520px, coming back when the room does. The AI tab has a pop-out button (⧉) that floats the same chat in the same frame; the panel shows a way back while it is out.
- The assistant's "look at the open page" tool now returns the page's own text: the whole Markdown of the open draft in the editor, the main area's text elsewhere (cut at 20,000 characters); the system prompt tells it to call the tool before answering about "this page".
- Fix: Copy on an XML/SVG code block in an AI reply copied nothing. DOMPurify dropped `data-copy` when the code contained `</title>` or `]>`; the value is now kept aside and restored after sanitizing (`lib/agent/answer.ts`). Those blocks were also never highlighted for the same reason.
- Removed: the assistant's own drag code and `lib/agent/dockFloat.ts` (now `lib/floating/box.ts`), the `.ag-dk.is-float` and `.ag-snap` styles.

## 2026-12-21 — Client action registry and the `ui` tools (agent runtime, §31)
- The browser now answers the assistant's client tools from one registry (`lib/agent/clientActions.ts`): `ui.snapshot` (page address and kind, title, selection) and `ui.open_page` (only addresses under /admin). Nothing above T2 can be registered; a test enumerates the registry. `useAssistant` calls it instead of answering "no such tool".
- New built-in contract `domains/ui/domain.json` with those two tools (T0, read, owner only), added to the assistant's packs and system prompt. `GET /api/admin/agent/packs` gives each tool's `client_action`, which is how the browser maps the tool a frame names to its action.
- Fix: an agent could not use a tool declared by another contract (`HostBindings.other_tools` was never filled). The host now fills it from every contract, so extra contracts' tools can be listed by the assistant's packs.

## 2026-12-21 — Select anything: the diff state machine under test, "Fix this error" keeps the error's headline
- `aiSuggestion.test.tsx`: a table-driven test of the multi-block state machine (show, put, remove, dismiss, typing in one block, deleting one, a paragraph above, layout kept, ghost text, accepting from the last block backwards), run against the plugin's state without a view.
- "Fix this error" (desktop bar and phone sheet) started with only the last four lines of the runner's report, which drops a compiler's headline (`error[E0308]: mismatched types`). `errorDigest` (lib/runnerReport.ts, tested) keeps a short report whole and a long one as its first line plus the last four; one function replaces two copies.
- Browser-checked what lane A had left unverified: runner-report prefill, Fix its arguments (rule mend, assistant repair, both), Convert in the tooltip's Turn into for a directive, and on the phone the directive rows, Convert ›, Fix this error and Add a column views. On the phone a directive's Turn into is still the Make-block list with no exact preview (open owner decision).

## 2026-12-21 — Select anything S11: the proactive chip (AGENT-PLAN §64.2)
- `ProactiveChip` (class `ed-pchip`, board `ea-pchip`) under a text selection that has paused for 2 s: the likeliest action (Shorten? or Expand?) as a button, "Never suggest this", and a close. At most one chip per selection, desktop only, waits while a bar menu is open; clicking runs the strip's own rewrite as a W1 diff, so nothing is applied without Accept.
- `useProactiveChip` reads the setting and the never list when the pause ends, so Settings changes need no reload. The pure policy (`lib/editor/proactiveChip.ts`) was already on master.
- Settings > AI > "While you select" (`ProactivePanel`): the switch (off by default) and a Reset for the never list, kept in this browser like the style rules.

## 2026-12-21 — The inbox says which saved routine asked (plan §21, board Agent "Inbox")
- A change that a saved routine's run left waiting for your yes already showed in the inbox (a routine's run is an ordinary admin run); each row now says "from the routine “name”" beside when it was asked (`Waiting.routine`, read from the routine's slot, `inbox::name_routines`). Conversations show nothing extra.
- Still not built: items from Claude Desktop (no MCP server yet) and "Stage in editor" for a published post.

## 2026-12-21 — Suggest more: RFCs, MDN, docs.rs, conference talks and an optional web-search provider (§65.1 R2, ADR-204)
- New port `ReferenceSource` (`app::ports`) and `infra::reference_sources`: the IETF datatracker (RFCs), MDN, crates.io → docs.rs, media.ccc.de join arXiv and OpenAlex, all keyless; results are interleaved and the documentation and talk indexes only offer records that share two of the topic's words. Every candidate is still fetched through `LinkChecker::fetch_page` and kept only when the page title matches; the model can drop but never add; quotes must appear verbatim; one search is one unit of the daily budget.
- `Suggested` carries `kind` (paper, article, video) and `summary`; the card's pill follows the kind, Add files the reference under it and uses the summary as the note.
- Settings → AI → "Web search for references": Off / Brave Search / Tavily and a secret field; stored in `site_settings.reference_search`, GET returns only the last four characters, PUT with no key keeps it, an empty key clears it; both routes are in `admin_ops` EXCLUDED. Off unless a provider and key are saved.
- Said plainly: YouTube and Vimeo cannot be searched without a key (oEmbed only describes a URL already known), so talks there are found only through a configured provider or by pasting the link.
- Tests: parsers per source with fake answers, interleaving, the topic-word gate, the provider and key rules, the key never in the view. Checked against the real indexes with the hardened fetch (`cargo test -p genuine-dev --lib live_suggest -- --ignored`).

## 2026-12-21 — Code project workbench lane 5: steps (scrubber, flag, glide, Changes, step colours, popup split; board CodebaseWorkbench §8, renderer v19)
- Scrubber: the step ticks are a 22px track with a thumb. Dragging shows the step under the pointer in a tip and moves the code on release; a tap on a segment, ←/→, Home and End step; the thumb is placed by a CSS fraction, so a resize needs no re-measure (`lib/codeProject/scrub.ts`).
- A flag on the first lit line names the step (`▸ step 2 · Push has two cases`); hidden on a phone, where the step line says it.
- Changing step glides the code to a third of the way down over `--dur-slow` by time (not frames, so 60/120/144 Hz agree; a jump under reduced motion), only when the lines were not already on screen. The step tint fades in and out as a layer of its own (a gradient background cannot be transitioned).
- Changes: a player button for a step whose file the step before also points at, when the file has `ins`/`del` markers; it flips the existing diff/result view.
- Step colours: optional `color=1`..`color=10` on `:::step`; the renderer writes `data-color` (named or the cycle by position, so old posts are unchanged), the reader colours lit lines, walkthrough strip, tick, badge and list row with it. Editor: ten swatches and Auto in the step card (`editStep` patch `color`). Five of the ten are distinct hues (pink, accent, teal, plum, orange) rather than tints of the first five, so neighbouring steps stay tell-apart-able.
- Popup split view: the Split button is back in the popup and Alt-click works there once the popup is 1100px wide (760px of code beside the 340px steps column); the right-hand file is remembered with the file and step.
- Renderer version 18 → 19; the editor WASM must be rebuilt.

## 2026-12-21 — Code project workbench lane 4: find by file pattern, a real output pane, toasts, Open in GitHub (board CodebaseWorkbench, renderer v18)
- Find in project takes a "Files" pattern (`src/**, *.rs`); the search skips files it does not match (`globMatches`).
- The Run output of a code project is a pane with a header: status pill (running with a live timer, then `exit 0 · 0.3 s` or the failure), close button, and its scroll place kept between runs unless it was following the bottom.
- Copy link / lines / all / zip confirm with the shared toast instead of a button tooltip.
- Optional `repo=owner/name path=folder` on `:::codebase`: the header gets an Open in GitHub link that follows the open file, and the line-selection chip gets "Open on GitHub" at the selected lines (`#L3-L5`). The renderer refuses values that could leave github.com (`..`, extra slashes), the editor's steps panel has a GitHub field with the same checks (`setRepo` command), old posts are unchanged. Renderer version 17 → 18, the editor WASM must be rebuilt.
- The file filter in the project explorer is the shared Typeahead with the file names as suggestions (fixes `fieldKinds` and `typeaheadCoverage` on master).
- Not built, on purpose: run presets and reader scratch edits. The runner only runs published source and changing the sandbox protocol cannot be tested without Docker.
## 2026-12-21 — Status pill no longer runs under the pin star; status columns fit the pill (owner bug screenshot)
- Editor Explorer pinned and recent cards: `.ed-ws .tree .it.pr` now grows to the pill (36 px minimum) and keeps 30 px at the end for the pin star, so a Live pill never overlaps it.
- Library table, wiki chapters and series parts: the status column is 116 px (was 94) so Scheduled fits the new pill.

## 2026-12-21 — Editor left panel (Explorer) upgraded; "More" shows only when something is inside (board 42 section 16, M470; owner "That editor left panel can also be improved", "Remove the more if nothing inside more")
- Explorer: Pinned and Recent are two-line cards (title over two lines, status pill, "edited 2h ago") with the star in its own 28 px column; section labels carry a count badge and a hairline; file rows use the topic-colour dot, the open file an accent bar, unsaved changes a warn "Unsaved" pill (was "M"); a hovered row trades its time for the star in the same slot; one quiet drag hint (was a boxed note); the filter shows "41 files" and "2 of 41" while searching. Group headers get the count badge for every `.tree` panel.
- The Library bar's "More ▾" is only drawn while a tab is folded into it (it used to show with "Everything fits in the bar."); the editor's proposed-change "⋯" only shows when it has Tweak or Accept/Reject all inside. M300 in the plan updated.
- Board 42 section 16 and plan item M470 added.

## 2026-12-21 — Nav group is Articles, Series, Wiki, Explore; Wiki and Articles pages untouched (owner "So its articles series wiki and explore", ADR 196)
- Reverts the tab folding of ADR 195 (#433): Graph and Discover are Explore's own tabs again, Explore is the fourth pill in the same capsule (desktop) and dock (phone), last, labelled "Explore". The Wiki and Articles tab rows, header crumbs and Settings > Navigation row are as they were. The phone-only Graph/Discover tabs from #353 are gone (`phoneExploreTab`, `dockArea`).
- Kept from #433: the nav pill drop settles by transform and navigates on `transitionend`, so there is no stutter.
- Board 37 (M414) text updated to match.

## 2026-12-21 — A real Topics index, and the topic chip row first on a phone (board 44, M464–M469; L-18, L-8)
- `/topics` is now a page of cards, one per topic: colour, description, posts, series and reading time, three top tags, "n of m read", the newest post and a read bar. Sort by Most posts, Newest or A–Z, kept in `?sort=`. It used to redirect to the biggest topic; old `/tags/…` links still land on their topic.
- On a topic page the chip row of all topics now lists every topic with the current one selected, and on a phone it is the first thing under the header, one line that scrolls sideways (dot and count, as board 42 draws the chips).
- Dates on topic pages already stay on one line and series parts already read "Part n · Title" (M35).
## 2026-12-21 — Code project workbench, lane 3: code intelligence in the reader (board CodebaseWorkbench §5)
- New `lib/codeProject/symbols.ts`: a per-language scan of the project's own files (Rust, Python, Go, JavaScript and TypeScript) for functions, methods, types, impls and constants with their extent, owner and the comment above; a name index with definitions and every place a name is written. No language server: matching is by name, inside the project.
- New `lib/codeProject/intel.ts`, attached by the reader: hover card on a name (kind, signature, doc, file:line, reference count), ⌘/Ctrl-click goes to the definition (across files, with a flash), F12 peeks it under the line, Shift+F12 lists references grouped by file, a breadcrumb in each file's path bar shows `impl Ring · fn push` for the first visible line and opens an outline of the file's symbols, ⌘/Ctrl+G goes to a line, and the popup's left margin shows a numbered badge on the first line each step points at (click jumps to the step). Fold chevrons are always faintly visible. Esc closes these one layer at a time before it collapses the popup.
- Not in this lane: the editor popup does not get hover or peek yet (the reader's markup is the target), and step badges are not coloured per step (lane 5).
## 2026-12-21 — Code project workbench, lane 2: explorer editing in the editor popup (board CodebaseWorkbench §3)
- The editor's explorer gets "+ Folder" beside "+ File", a right-click menu on every row (Rename F2, New file here, New folder here, Make/clear entry file, Delete) and the reader's filter field from six files (`/` from a row focuses it, Esc clears, "No file matches"). Rename, move by drag and delete were already there and still follow tabs and steps through the existing commands.
- The popup's explorer edge can be dragged or moved with the arrow keys (160–480px) and is remembered in this browser; the drop target now reads as a boxed folder with a bar on the files beside it.
- A tab shows the amber dot for a file that is new or changed since the editor opened.
## 2026-12-21 — Status label pill (board 42, M456) and no header counter at zero (owner "change")
- `StatusLabel` (`.k-status`) is the tinted pill with a dot from board 42 section 8, in the state colour (`--sc`), in the Library table, series, Home and the jobs tray alike; Live's dot breathes on `--dur-pulse` (new token) and is still under Reduce motion. The per-page overrides of its size and the Home cards' topic-colour override are deleted.
- The header counters ("scheduled", "drafts", "new this week") are not drawn at zero.

## 2026-12-21 — List density and the admin home per device: Settings → On this device (board 29 M291, M295)
- Comfortable or Compact rows, one choice for readers (in Aa, and on the Articles page, which no longer keeps its own copy in the address) and one for the admin pages. Both are kept in this browser (`comfortPrefs`) and written as `data-density` and `data-admin-density` on `<html>` before first paint; `styles/_density.scss` names the lists each audience sees.
- The admin home (Library) keeps which cards it shows per device class, so a phone can hide the Insights strip or This week while a desktop keeps them (`adminHomeCards`, `lib/adminHome.ts`). What a device hides is stored, so a card added later shows until it is hidden.
- Removed: the `density` Articles query parameter and the `.wri-table.dense` rule; the control writes the reader's preference instead.

## 2026-12-21 — Opening an answer in the assistant panel never fails silently
- The panel now says why a conversation could not be shown (the assistant is still answering in it, or the conversation could not be loaded) instead of opening empty (`DockChat`, `useAssistant.openThread` rejects with words for the owner).
- Ask your analytics opens the answer panel when the server's reply carries no conversation (a backend not yet updated), instead of opening an empty assistant panel.

## 2026-12-21 — Series "What you'll be able to do" cards: tinted stage, large diagram, bold title, a button to the part (board 42, M464; owner "improve")
- Drawn as section 15 of board 42, then built: the diagram sits on a stage in the card's colour at 1.5 times its old size, the title is 20 px bold, and "Part 1" is a 34 px button that opens the published part (a plain label in the Library preview of an unsaved series). `SeriesOutcomes` takes the series' `parts` for the link. The old `.k-card`/`.dia`/`.bx` block in `_reading-kit.scss` had no other user and is deleted.

## 2026-12-21 — The header counter pill: "new this week 3", "scheduled 2", "drafts 4" (board 42; owner "change")
- `.hd-chip` is a 32 px tinted pill in its colour with the number in a round badge, the recipe of the topic chip, instead of a grey outline with a dot. The API latency chip on the admin bar shares it.

## 2026-12-21 — Most read in the Articles side panel: big rank, bar that names its unit, same height cards (board 42, M457; owner "this too")
- The panel's cards were a faint "#1" and a 2 px line, and their height followed the title. Each card is now `RankNumber` (big mono "01" in the topic colour) beside a title clamped to two lines (reserved height) and a `Meter` reading "2,201 reads"; the Topic page's series cards use the same `Meter` ("1 of 3 parts"). `Meter` (`components/ui/Meter.tsx`) is the static form of the one progress bar (`.k-rdbar`). The 2 px `.ly-itb` line is deleted.

## 2026-12-21 — Explore folded into Wiki and Articles on every screen; the nav pill lands without a stutter
- No Explore area on the header or the dock: Graph is a tab of Wiki and Discover a tab of Articles on desktop and phone; /graph lights Wiki and /discover lights Articles; the crumbs read Wiki / Graph and Articles / Discover. Settings > Navigation keeps one row that switches the two tabs.
- Dropping the pressed-and-dragged nav pill: it settles on `transform` alone (no width animation), the page changes after it has landed, and the tabs' thumb stays put instead of sliding again.
## 2026-12-21 — Settings → Features and words: switches for guestbook, short notes, glossary, newsletter and code runner, and names for three sections (board 29 M297, M298; ADR-195)
- New blobs `site_features` and `site_words` with public reads and owner writes, history, and a `features` reset section. A part that is off answers 404 on its write route and its page shows the 404 screen; the newsletter and run controls are hidden by `data-features-off` on `<html>`.
- Words (Articles, TIL, Guestbook) are written once in Settings and read through `lib/words.ts` by the navigation labels, the page titles and headings, the Library collection label and the admin Guestbook tab.
- Comments, Wiki and Ask keep their own switches elsewhere; the page links to them. Not yet: short notes still appear in search, feeds and the graph when off; emails and the graph legend keep the default words.
## 2026-12-21 — Header links, one progress bar, stat strip, search topic row (board 42, M448, M450, M451, M453, M457; owner "use suggested except the Library table")
- Card-header links (`.ly-pnh a`) are 34 px ghost buttons with a chevron, quiet until hover; header buttons (reset, clear) are borderless 34 px buttons; 40 px on touch. They show only when something is behind them: "All 12" on the Topic page's Latest only above five posts, Library aside's Up next link only with something queued, Site health "Open" only with something to fix, Discussions "GitHub" only with threads; an empty Discussions card says what will appear. The "→" is gone from the words.
- `.k-rdbar` is the one progress bar: 8 px track with an end knob that follows `SmoothFill`'s eased value (`--p`); Settings usage and reindex, Ready to publish, Library first run and Discover's "How these were found" all use it, and so does Discover's per-result distance bar. The duplicate 4 px `.k-rdbar` rule is deleted.
- The Topic page stat strip is one row with 14 px padding and a line under each number (series parts, in progress, average reading time, "of N", "7 weeks ago"); `stripContext` and `agoLabel` in `lib/topicPage.ts`. Articles header tiles share one shape (Read is "5 of 14", the ring and the accent-bordered Saved tile are gone) and This year gets a 12-month mini bar (`lastTwelveMonths`, `TileBars`); Discover and Wiki lose their accent-bordered tile too.
- The ⌘K palette shows a Topic row under a typed query with only the topics that have hits and their counts; choosing one narrows the results to its documents (`topicHits`, `onlyTopic`).
- Not built: M455 small action buttons (board 41's insight actions already draw them), series part segments and Most read bars (board 41, Home), Library.

## 2026-12-21 — The assistant panel can float (board 16, "Pulled free"; owner ask)
- On a desktop the panel can be pulled free by its header and left floating over the page, or snapped back with the ⇥ button or by dropping it on the right edge (a dashed "Drop to dock" zone shows). The page stops making room while it floats. Mode and place are remembered (`genuine:assistant.dock.mode`, `.box`); a phone keeps its sheet.
- Smooth on the GPU: the panel is a `will-change: transform` layer placed with `translate3d`, and a drag writes only the transform in `requestAnimationFrame`, never `left`/`top`, so no layout runs per frame. Pure geometry (clamping so the header stays reachable, the drop zone, stored-box parsing) is in `lib/agent/dockFloat.ts` with tests.
- Deviation from board 16: the header gap is 6px (not 8) so ⇱/⇥, History, Undock and × all fit in 380px.
- CI follow-up: the floating rule's `left: 0` carries the `physical:` mark the logical-CSS check asks for (the float place is stored in window pixels).

## 2026-12-21 — Code project workbench, lane 1: polish and shell (board CodebaseWorkbench §2, §10, §11; owner "Ok build")
- Header buttons sit in three capsules (look, take, size) with the shortcut in each tip; the popup hides the empty Size capsule. The editor popup groups Commands/Replace and Expand/Delete the same way.
- Tabs: at most 150px with the full path as the tooltip, a 36px fade where more tabs run past the edge, the active tab's top rule in the accent. A `.dirty` amber dot is styled for lanes 2 and 4 to switch on.
- Explorer: one 34px row (44px on touch), a filter field from 6 files (`/` focuses it, Enter opens the first match, Esc clears), "No file matches", a draggable and keyboard-resizable edge (160–480px) that is remembered per block. The file list is now a `role="tree"` inside a labelled `nav`, so the filter is not inside a tree.
- One focus ring (2px accent, inset on rows and tabs), gutter numbers `--mut` at .85 and dimmed lines at .62 for 4.5:1, `--gutter-w` token, popup radius 16 and 6px controls, an empty state with "Open <main file>".
- The popup remembers the last file, step and explorer width per post and block in localStorage (`cp.m.<path>#<id>`, a deep link wins); a one-time hint (`cp.hint`) on first open; swipe left/right on code that does not scroll sideways turns steps; on a phone the step text is one line with a handle that opens all of it.
- `RENDERER_VERSION` 17; new pure modules `memory.ts`, `filter.ts`, `swipe.ts` with tests. Not in this lane: the output pane and run states (lane 4), the dirty dot's data (lanes 2 and 4).
## 2026-12-21 — One topic chip, one topic pill and one seen glyph (board 42, M449, M452, M454; owner "use suggested except the Library table")
- `TopicChip` (34 px tinted chip, count badge, solid selected state; under 700 px a counted chip is a dot and its count and only the selected one shows its name) replaces the outlined `k-chip` on the Topic page switcher, Home Latest, the phone Writing chips, TIL and the changelog, with the topic colour on the dot (the Topic page used grey). `wri-chip` and the `topic-switch` overrides are deleted.
- `TopicPill` (tinted pill with dot, same recipe) replaces the dot-and-word `k-tp` topic marker in the Writing list and phone rows, Home Latest rows and cards, the post, series and wiki headers, the review page and Discover passages (`dsc-topic` deleted). The Library table, kanban and calendar are untouched.
- `SeenGlyph` (new, started, read, updated, not read; the word on hover and as the accessible name) replaces the half-filled square (`.k-tr .st`) in the Writing, Home and Wiki lists and the "● updated" pill (`badge-upd`, deleted) in the Writing archive, cards and Recently revised.
- Not built: M456 (status label pill) moves the label the Library table also uses, so it waits for the owner.

## 2026-12-21 — Code project workbench: record board for the popup polish and the next features (owner ask "Ok build")
- `docs/redesign/CodebaseWorkbench.dc.html` draws everything asked for after the Expand popup: toolbar and tabs, explorer editing, reading code (hover, definition, references, outline, folding, step blame), find, run output and presets, steps (scrubber, flag, diff, colours, split), share (zip, GitHub, line links), polish, memory and phone. Includes the audit of 12 rough edges and the five build lanes. Mini map and keyboard map are left out on the owner's word.
## 2026-12-21 — Insight cards keep their buttons on the bottom edge; the reader's cards get a real button
- Articles Insights panel and admin home strip: the action row is pinned to the card's bottom (`grid-template-rows: auto auto 1fr auto`), cards in a row share one height, and the strip's items are equal columns with a two-line headline, so a longer body or headline no longer moves the buttons.
- Reader insight cards on Articles (Start part 3, Show unread, Read it, Resume…): were a whole-card link with a bare "→" label; now a card with the same `ins-go` button as the owner's cards, pinned the same way. They have no Why/Snooze/Dismiss icons because they are worked out in the browser and keep no state.

## 2026-12-21 — Library: a failed load shows its reason and a Try again button instead of sending the owner to sign in
- `LibraryBoard` treated any failure of the document list as "signed out" and pushed to `/admin/login`, so a server error (a refused request, a migration not run, a down API) looked like a Library that would not load. Only a 401 goes to sign-in now; anything else shows "The library could not be loaded", the server's own reason and a Try again button. Checked on a production build against the dev data: the Library loads at 1440, 820 and 390 on every collection, with and without the assistant on.
## 2026-12-21 — Left panel cards without the 3 px bar (board 42, M446; owner "use suggested")
- The bar is gone from every `.rail-row` (Writing topics and series, Series, Wiki books, Discover and Graph pages, the footer's Latest, the newsletter outcome page, Settings, Library collections) and the description no longer reserves two lines, so a card is as tall as its content.
- What the bar said moved to something that names it: `ReadPips` (one square per post, filled read, half started, "2 of 5 read"; `lib/readPips.ts` buckets more than 18 posts) on the Writing, Series and Wiki rails; the live, draft and scheduled counts on the Library collection cards (zeros are not printed); one to three current values on Settings cards (the site name and links, the AI provider and embedding model). The Library table and its filter are untouched.
- Deleted with it: the topic tag and "topic · 2 read" footer on Writing cards (and `commonestTag`), the series topic chip on the Series rail (its `topics` prop), `PageRow`'s `weight` bar, the Settings per-section bar colour, the whole unused `.k-rail-*` copy of the rail in `_kit.scss`, and the unstyled `disc-rail-*` classes on the newsletter outcome page (now a normal rail card).

## 2026-12-21 — The assistant button in the public navbar for the signed-in owner (board 43, M458–M463; owner ask)
- `docs/redesign/Refresh43-Assistant-in-navbar.dc.html` draws who sees it, the desktop header, the docked panel beside a post, and two phone options; `REFRESH.md` and `REFRESH-PLAN.md` list M458–M463. Built: option A (✦ in the phone header, and in the reader bar before Share on a reading page).
- The public header shows the admin header's ✦ (`AssistantButtons tray={false}`, no jobs tray) when the owner is signed in and Settings → AI has the assistant on; a visitor's header is unchanged.
- The panel is mounted once, in the root layout, instead of in the admin layout: `AssistantProvider` wraps the app and `OwnerDock` loads `AssistantDock` lazily, only for a signed-in browser, so the owner keeps one conversation from a post to the Library and a visitor never downloads the panel. `AppChrome` takes it as `dock` so it can read the page's place.
- "Looking at" works on public pages: the label is the area and the post's title, the sentence sent with a request gives the address, and a post the owner is reading gets "Summarise this post" and "Check the claims" as quick chips (`pageKind` "reader"). The chip's label now ends in an ellipsis instead of running past a narrow panel.
## 2026-12-21 — ⌘K: the preview pane grows with a resized palette; Ask says why it can't answer
- The right-hand preview was a fixed 270px, so a wider palette only stretched the results; it is now 38% of the palette (270 to 640px) and shows more of the snippet when the palette is taller.
- With the assistant off or without a key, the ✦ Ask tab and the "Ask: …" row were disabled or silent. The tab now opens a panel with the reason and "Open Settings → AI", and the row says why and opens Settings → AI on a press. An answer now appears under its Ask row, as the board draws it, not above it.

## 2026-12-21 — The "Pages" button on Wiki, Series and Articles at tablet width (board 33 M343)
- Wiki pages, Series and Articles use `OneRailLayout` like Discover: from 701 to 1100px the content takes the page and a 70px strip with a "Pages" button opens the rails beside it (books and outline, the series list, topics and the rest of the Articles rail) and closes them again. Graph already has its own opener (Modes), so it keeps it.
- The tablet topic chip row on Articles (#417) is removed: the one rail carries the topics, and the chips would have shown twice. The frame's grid got a flexible fourth row so a long article does not stretch the toggle row.
## 2026-12-21 — Session guard on every admin page, editor selection bar on the shared menu (board 33 M355, M346)
- M355: the "Signed in for N more minutes · Stay signed in" strip and the "Sign in again" sheet were only in the editor. They now cover every admin page (`components/admin/session/AdminSessionGuard.tsx`, mounted in `app/admin/layout.tsx`, not on the editor routes, which keep theirs): a strip under the header five minutes before the token ends, and a sheet over the page when it has ended or a request came back 401, so a half-filled form or an unsaved Settings change is still there after signing in. `authed` announces a 401 with an `auth-refused` window event; `useSessionGuard` moved to `components/admin/session/` and listens for it. The strip and sheet are one pair of components (`SessionParts.tsx`) used by both guards.
- M346: the editor's selection bar (visual and Markdown view) is now the shared `SelectionMenu`: Ask ✦ and Link in the bar, in the same order as the reader, and everything only the editor does (the four rewrites, Suggest, Ask about this, Make block, Tools, and for code Explain, Add comments, Add a test, Tighten, Convert, Fix this error) behind "⋯". A choice from "⋯" closes the list. Image, table and directive selections keep their own block actions.
## 2026-12-21 — Board 42: small parts, options for the left cards, status filter, stats, topic marker, links, search topics and seen marks (owner ask, not built)
- `docs/redesign/Refresh42-Small-parts.dc.html` draws Today (the real classes) next to up to three options, desktop and phone where the part appears: the left panel card without its 3 px bar (pips, ring or plain; Library status split; Settings values), the Library status filter with counts, a single stat strip, one tinted topic pill, ghost "Open" buttons plus a rule that "Open", "all" and "+N more" only show when there is something behind them, a topic row in the search palette that lists only topics with hits, and one glyph set for new, started, read and updated. Nothing is built until the owner picks one per section (M446–M453, R50).
- Board 42 extended the same day after the owner's screenshots and "Ya" (bigger and bolder, tinted topic pills with count badge and a clear selected state, buttons with icons and 34 px hit areas, one version everywhere): topic chip bar with counts, small text actions (Open, Why, Snooze, Dismiss), status labels and thin bars added as sections 5, 7, 8, 9 (M454–M457); the suggested options of the earlier sections now use the same 34 px recipe.
## 2026-12-21 — Home: Most read as cover cards, Series cover cards, insight card actions (board 41 owner picks)
- Home "Most read this month" (`MostReadMonth`): board 41 C's cards (cover, outlined rank numeral, ribbon, reads bar) in A's layout, one lead card and two beside it; below 700px of its own width the cards stack (container query). Same place as before; the section head and "All N posts" link are unchanged.
- Home Series (`SeriesCards`): board 41 B, cover cards with the status label, read/total count, a segment bar (read, planned) and one action from the reader's progress: Continue, Start, Notify me (caught up with parts planned) or Read again. Below 400px of the card's own width it becomes a compact row with a quiet link. Topics stay as they were (owner: "already fine").
- Insight cards (Articles panel, admin home strip): the link-like buttons are now one primary action plus Why, Snooze and Dismiss icon buttons (`components/admin/InsightActions.tsx`). Snooze offers Tomorrow, In 2 weeks and Next month; Snooze and Dismiss fold the card to a "Snoozed until … / Dismissed · Undo" line, and the answer is sent 6 s later (`UNDO_MS` in `useAgentInsights`), so Undo only cancels it and the API is unchanged. Pending answers are sent when the panel closes. The Library suggestion card keeps its own "Not now".
- Removed: `seriesCaption`, the old `.hm-ss` text card styles, and the `.go/.acts/.mini` insight rules in `_writing.scss`/`_library.scss`.

## 2026-12-21 — Heatmap weeks filter the Articles list, tablet topic chips, code popup closes with a motion, Library filter bar aligned
- Articles (desktop): each week of the Publishing activity heatmap (the bottom panel, under the Insights panel's old slot) is a button. Picking it sets `?week=<Monday>`, filters the list to that Monday–Sunday, scrolls the list into view and says so in the caption ("1 Dec – 7 Dec · showing 3 of 28 · clear") and in a "Week of …" filter chip. Cells take the colour of their day's topic. `week` is validated as a real day in `parseWritingQuery`; empty weeks are disabled.
- Articles at 701–900px: the rail's tall topic and series cards are replaced by one row of topic chips with counts under the filter field (board 4, M40); above and below that range the rail is unchanged.
- Code project popup (reader and editor): closing now shrinks the popup back into the block's place (`lib/codeProject/popup.ts` `moveFrom`, replacing `growFrom`), keeping it above the dim until it lands, while the dim fades out. On a phone the reader popup's header is one row as the board draws it: collapse as an icon, title, Run, find, view, copy, zip.
- Library filter bar: two aligned rows (search and status chips; Changed since, Refresh, sort, List/Board), every control 34px. The "Changed since" label no longer floats above its field (`.dtf.compact .dtf-label` is centred).
## 2026-12-21 — Board 41: options for Home's Most read, Series, Topics and the insight card actions (lane A, owner ask, not built)
- `docs/redesign/Refresh41-Home-lower-redesign.dc.html` draws three directions each, desktop and phone, in the same place Home has the sections today: Most read (lead and two, leaderboard, big numerals), Series (track, cover shelf, continue first), Topics (tabs and panel, proportional tiles, index) and the agent insight card actions (button and icons, footer bar, button and overflow menu). Nothing is built until the owner picks one per row; plan items M437 to M445.

## 2026-12-21 — Smart quotes, spellcheck language and Slow motion ×5 (board 27 M213, board 29 M173/M206)
- Settings → Writing defaults: **Smart quotes** (straight quotes become curly as you type; `components/editor/extensions/smartQuotes.ts`, code blocks keep straight ones) and **Spellcheck language** (Off, English US/UK/India, Deutsch, Français, Español). Both are fields on the `writing_defaults` blob with serde defaults, so a blob saved before them reads as off. The editor reads them when it opens: the browser spellchecks only in the chosen `lang`, and stays off by default as before.
- Appearance popover → Comfort: **Slow motion ×5** (per browser, `data-slow-motion` on `<html>`, before first paint) sets `--motion-scale: 5`, so every token-driven motion runs five times as long for review. It beats Calm.
## 2026-12-21 — One finished medal everywhere, with the count and a tick taking turns
- New `ui/FinishedMedal` (+ `styles/_medal.scss`): the series completion card's ring, moved out of `_series.scss`, with "n/n" and a drawn tick that morph into each other and back on a 6 s loop (paused off screen by `useLoopPause`, scaled by `--motion-scale`; under Reduce motion the ring stops and the tick stays up).
- The end-of-post "Finished · n min" moment (M72) now uses the same medal (small, "1/1") instead of its own ring and check, so the two finished states cannot drift; its old `fm-ring`/`fm-check` styles are deleted.
## 2026-12-21 — Refresh lane F: comment tiles (board 31, M246–M250)
- Replies one level deep: a reply to a reply lands under the thread's root. Migration `0104_comment_threads.sql` is additive (`parent_id`, `held`, `by_owner`, reply-alert columns).
- Comments are Markdown with a Write/Preview tab. `render_comment` in the render crate escapes raw HTML, drops images and directives, marks links `nofollow ugc` and highlights fenced code like a post (ADR-194).
- New comments wait for the owner (Settings → Comments, "New comments wait for my approval", on by default). The reader sees "Thanks. It shows once I've read it."; the owner sees a "waiting" cell in the bell's queue and Approve and Reply on `/admin/comments`.
- Optional "Email me when someone replies": double opt-in confirm mail, a reply mail per confirmed follower, and `/comments/confirm/{token}` and `/comments/stop/{token}` pages (stop erases the address).
- Loading skeleton and an empty state with "Write a comment". The block is still behind `NATIVE_COMMENTS_ON` in `PostPage.tsx` (comments are off until Discussions or this returns); flip it to show them.

## 2026-12-21 — Code project popup on a phone: Code | Files | Steps (board CodebaseExpand §4)
- Under 860px the Expand popup is the whole window and shows one part at a time, picked in a segmented bar under the header: **Code**, **Files** (the explorer with 44px rows) and **Steps** (the walkthrough list in the reader, the steps editor in the editor popup). Opening a file, or tapping a step in the reader's list, goes back to Code. The editor's button reads **Done** there. The renderer emits the bar (`cp-pseg`, only when the project has files and steps to switch between), `RENDERER_VERSION` 16; the pane is reader state (`pane`, `setPane`).
- Fixed a phone bug in the editor's code area: touch screens force 16px text areas (iOS zoom), but the highlighted layer and gutter behind the text area kept the code size, so every line showed twice. The code area now uses 16px on touch for all three.
- The editor popup dims the page with its own shadow instead of the page-level scrim, because the editor's panels make stacking contexts that put the scrim over the popup on a phone.

## 2026-12-21 — Code project Expand popup (editing) (board CodebaseExpand §3)
- The block's form has an Expand button (⌘⇧E in the form, Esc from anywhere collapses): the same block drawn as a popup the page minus 20px, with the explorer, tabs and code as before and a 340px panel on the right that edits the walkthrough: the step list (drag or Alt+arrows to reorder), the picked step's file, lines and narration, ↑ ↓, Remove, a new **Use selected lines** that points the step at the lines selected in the code, **+ Step from lines**, the entry file, how much of the 64 KB / 24 files the project uses, and Checks with their Fix. It is one document and one undo history with the inline form: there is no Save or Cancel.
- The Block tab for a project no longer repeats those fields; it keeps one **Open project editor** line (`CodebaseInspector`), and the panel moved to `StepsEditor.tsx`. The grow-from-the-block animation is shared with the reader (`lib/codeProject/popup.ts`); the page keeps the block's room behind the popup.

## 2026-12-21 — Code project Expand popup (viewing), replaces Present (board CodebaseExpand §2)
- New Expand button right after Run on every code project block (⌘⇧E toggles, Esc or a click on the scrim collapses). It opens the block as a popup the page minus 20px: file explorer and code on the left, the whole walkthrough on the right (Back/Next/Play, step ticks, every step's text with the current one open and kept in view; clicking a step goes there). The popup grows out of the block's place with a 300ms time-based animation (fade under reduced motion) and the page keeps the block's room behind it.
- Deleted the old Present view: `present` state and `setPresent` became `expanded` and `setExpanded`, the browser-fullscreen request, `.cp-present`, `.cp-pwhere` and `.cp.present` styles are gone. Project search now works inside the popup because the explorer stays. Under 860px the popup is the whole window with the walkthrough under the code (the phone sheet is a later step). `RENDERER_VERSION` 15.

## 2026-12-21 — Code project explorer: tree with chevrons, folder and file-type icons (board CodebaseExpand section 5)
- Reader, editor form and inspector file lists draw the same explorer rows: a rotating chevron on folders, folder icons (open/closed), a file-type icon per extension tinted in the language colour, and 1px indent guides. Rows no longer carry a text label such as `rs`; `codebase.rs` and `lib/codeProject/tree.ts` now emit an icon key (`iconKey`), and `RENDERER_VERSION` is 14 so stored posts re-render.
- Icons come from Devicon (MIT) through `frontend/scripts/gen-file-icons.mjs`, which writes `styles/_file-icons.scss` as CSS masks (no runtime request, no raw colours); markdown, SQL, config, make and lock icons are drawn by hand. Re-run the script after bumping the package.

## 2026-12-21 — Ask answers with room to open, built (board 39, M417–M436, ADR-193)
- Every reader and owner Ask card (Ask this post, Ask this series, Make me a path, the reading pill's ask, Ask your analytics, the ✦ corner on an item) now keeps one size: the question, a two-line plain-text preview with a fade, a mono meta line and one Open button (`components/ai/AnswerSlot.tsx`). An answer short enough to fit stays whole with an "Ask a follow-up" link. Open is live from the first token and the panel never opens by itself.
- Open shows the answer in the assistant dock for the owner (Analytics now answers through an agent thread, so `POST /admin/analytics/ask` returns `{answer, thread}`), and in a new answer panel (`components/ai/AnswerDrawer.tsx`, store `lib/ai/answerPanel.ts`, mounted once in the root layout) for readers and for the owner when the assistant is off: docked from 1400 px, over the page edge with a shadow below that, a bottom sheet on a phone with Back, drag and scrim.
- One renderer for every AI reply (`components/ai/RichAnswer.tsx`, replaces `AnswerBody` and the reader's plain-text `AnswerView`): Markdown, `:::` directives and highlighted code, also in the editor's AI tab. A reader's reply links only to this post's sections and this site's posts (`answerHtml(…, "site")`); an unclosed `:::` block waits as plain lines while streaming (`lib/ai/answerText.ts`).
- Previews strip markup: code becomes a chip with its language and length, a callout its kind, a table the word table (`lib/ai/answerPreview.ts`).
- Both assistants are taught the format: a new `answer-format` system segment in `domains/assistant/domain.json`; a test renders the callout example in the prompt so it cannot drift from the renderer.
- Deleted `AnswerBody`, `AnswerView` and the `.cmp-answer`, `.cmp-text`, `.cmp-cite`, `.ax-answer` styles.

## 2026-12-21 — Board 39: Ask answers with room to open (M417–M436)
- New board `docs/redesign/Refresh39-Ask-answers.dc.html` (desktop and phone, light and dark): lists every Ask slot, and proposes one rule for all of them, a card that keeps its size (question, two-line preview, Open) with the full answer in the assistant dock, a reader answer drawer, or a phone bottom sheet. Why: the analytics card's answer ran down a 300 px rail. The owner approved it; the board gains a rich-replies section (Markdown, highlighted code, `:::` directives in every AI reply, light and dark, M432–M436), drops the allowance pill (the API reports no count) and matches the dock's overlay rule below 1400 px.

## 2026-12-21 — Board CodebaseExpand.dc.html: Expand popup, explorer tree with icons (proposal)
- New board `docs/redesign/CodebaseExpand.dc.html`: an Expand button on every code project block (reader and editor) opening a full-size popup, a project editor with the step text written beside the code (replaces the inspector's Block tab for projects and today's Present view), a tree explorer with indent guides, folder icons and file-type icons, the steady player, and the phone sheet (Code / Files / Steps). Proposal only: nothing is built until the owner keeps or changes it.

## 2026-12-21 — Code project block: edit-mode fixes (owner's screenshots)
- The block's form keeps the explorer beside the code down to a 480px block (a 176px column from 640px); only a phone-width block stacks it, at most 160px tall. It used to stack at 640px and the code got a few lines. The reader's phone rules (single column, explorer hidden) are overridden in `_editor.scss`, since editing has no files sheet.
- The pink bands over the code were the browser painting the code area's text as selected when the block is selected as a whole (a node selection puts it inside the page's selection range). An unfocused code area now paints no selection.
- Step chips: the label and "+ Step" stay put, only the chips scroll, with a fade at the edges and the picked chip scrolled into view; a chip's text is cut by CSS (ellipsis), not at 18 characters. The header's Commands, Replace and Delete sit in one group.
- Unselected, the block's own buttons (Back, Next, Play, Restart, ticks, files, tabs) work in place in the editor (`Rendered interactive`); a click on anything else still selects the block into the form. Before, every click on the preview only selected it.
- The narration box keeps one height for the whole walkthrough, in the editor and on published posts: activation lays each step's text and "where" line over the visible one, hidden, in one grid cell (`reserveSpaceFor`, `.cp-say-stack`), so Back, Next and Play no longer move when a step has more text. The Play button keeps its width when it says Pause.

## 2026-12-21 — Time and dates (lane F, board 27 M209)
- One module writes every date and time (`frontend/lib/dates.ts`): `formatDay`, `formatTime`, `formatDateTime`, `formatWeekday`, `formatMonth`, `formatWallTime`, plus `weekOrder`/`weekColumn` for the first day of the week. About 75 places that each had their own `Intl.DateTimeFormat` or `toLocaleDateString` now ask it; days read "20 Dec 2026" or "2026-12-20", times on the 24-hour or 12-hour clock.
- Settings → Time and dates: time zone, how a day is written, clock, first day of the week (Monday, Sunday or Saturday), with a preview that runs the real formatter on the unsaved choice, Reset, and an entry in Settings history. Blob `time_settings` (no migration), public `GET /time-settings`, owner `PUT /admin/time-settings`.
- The root layout reads the blob and hands it to the server's and the browser's copy of the formatter before anything renders a date (`TimeSettingsBoot`), so server and browser write the same text.
- First day of the week reaches the date picker, the publishing Calendar (month, week, year), the best-slot bands, the phone Library's "This week" card and the Calendar's day names. Statistics heatmaps stay Monday first.
- Dates that used to read "Oct 29" now read "29 Oct" (the owner's board style); tests that pinned the old text are updated.
- Known: the Calendar groups days by the browser's zone whatever the zone setting says; the header clock is the visitor's own time.

## 2026-12-21 — Newsletter card only when it fits (board 40, M427–M431)
- New board `docs/redesign/Refresh40-Newsletter-card.dc.html` (desktop and phone, light and dark): who sees the card, when it appears, and the card with the grey "Each email: …" box folded into its paragraph.
- The end-of-post "Get the next one" card (`PostSubscribe`) is no longer in the page until the post is finished (the same 90% line as the Finished moment), so a reader who skimmed to the foot never sees it. It rises in with the next step after the Finished moment.
- New `lib/subscribePrompt.ts` (tested): "Not now" hides the card for 30 days instead of for ever; a sign-up, a confirmation link opened in this browser or an "already subscribed" answer hides it for good; the unsubscribe page clears the answer. The old plain `"hidden"` value is ignored, so a reader who tapped Not now before is asked once more after finishing a post.
- Removed the `.nlp-pv` preview box (M88) and its style; the series line "Next up: …" now sits in the paragraph.

## 2026-12-21 — Check the pages a draft cites (AGENT-PLAN §34 W3, partly)
- New route `POST /admin/claims/verify` (T0, 40 a minute): takes the draft and one claim id, reads the pages that claim cites (own posts from the database, other sites through the hardened link checker, 1 MiB cap) and answers supported / unsupported / contradicted / cannot tell, with the page's own sentence shown. Never "verified" without that sentence; a paywalled or script-built page is "could not read it" (ADR-191).
- A `SourceReader` port (`app/ports.rs`; the model is the shared `TextModel` port, metered by `infra/ai/model.rs`) with `app/claim_check.rs`: rules first, then a separate verifier model call only when the rules cannot decide; its quote must appear on the page or the answer is dropped. Tested with fakes (7 tests); no model key exists in the sandbox, so the live model path is untested.
- `render::claims` claims carry a stable `id`; `plain_text` added. `linkcheck` gained `fetch_readable`; `infra/page_text.rs` turns HTML into readable text.
- Editor: a "Check claims" card (AI tab) lists claims worst first, checks the cited pages one by one with Stop, and offers "Add the source as a reference" (the claim sentence becomes the reference's cite quote). Checks shows a note for each contradicted or unsupported claim. Board section 8's action row updated.
- Not built: the per-post claim index and contradiction judge (P4 W5), and all of W4 (run every block of a draft).

## 2026-12-21 — Title and hook lab, TL;DR and the share preview (lane F, AGENT-PLAN §64.3, W6)
- Title and hook lab: five titles and five openings from the draft; each length is measured in the browser (`lib/editor/titleLab.ts`), a title over 60 or an opening over 155 characters shows what a result would cut, and the search result for the picked title is drawn. "Use" fills the Title (and the Share title when ticked); the slug follows only while it is empty or still what the old title made, and only on a draft. "Add as the first paragraph" inserts the opening at once (⌘Z undoes it).
- TL;DR: the post in one line (becomes the summary, held to the 160-character limit) and in three (a callout at the top), written only from the post.
- The AI tab's chips come from the registry (`chip: true`); the "Suggest 3 titles" and "Write the summary" chips and the `titles` card are deleted, the lab and TL;DR replace them.
- The Metadata card ends in a share preview (link card from the share title or title, summary and cover, measured and cut as shown) with "Write a share title" and "Open the title lab".
- Board `EditorAssist.dc.html`: the title lab section gains a TL;DR card; the opening is inserted directly rather than through a block diff.

## 2026-12-21 — Refresh lane F, part 22: the deploy log follows until you scroll up (board 31: M258)

- Settings → Deploy: the log keeps following new lines until you scroll up, then stops and shows "Jump to latest ↓" (it used to snap back to the end on every line). Deploy's confirm dialog, Backup's and Publish's Test action and Security's audit list already used the shared parts; this was the part that did not.

## 2026-12-21 — Select anything, part 6: the phone sheet for every kind (AGENT-PLAN §64.1 S10)
- The phone's "Ask about this" sheet lists the actions for what is selected (words, code, an image, a table, a directive block) as 48 px rows, with ›-rows for the ones that need a choice (Convert, Sort, Add a column, Fix this error, Change variant, Turn into).
- Words on a phone now also get Suggest and Ask about this (in the panel), and the sheet's Ask makes the same block diff as the desktop bar instead of the older composer card.
- `askAboutSelection` (`components/editor/askAbout.ts`) and `runnerErrorAt` (`blockAssist.ts`) are shared by the desktop bar and the sheet.

## 2026-12-21 — References: health, dead links get a Wayback copy, duplicates merge (R4; lane B; ADR-188)
- References are now link-checked: `infra::health::page_links` adds a page's `metadata.references` addresses to its body links, for the background run and the Tools health report (a dead reference shows under Broken links and raises the existing notification).
- `infra::wayback`: the Availability API asked through the hardened fetch (`LinkChecker::fetch_json`, new), only a 200 snapshot on `web.archive.org` accepted; answers kept in `reference_archives` (migration 0101, additive), asked again weekly, 25 per run. Parser table-tested with a fake response; DB test for the stored-copy path.
- `POST /admin/references/health` (listed in `admin_ops`, T0): each address's state and copy.
- Health card in the References fold ("References · 3 to look at"): "Wayback has a copy from 2023 · use it" (or "no copy · Remove it"), "Listed twice · Merge them", "Correct it to Paper"; all fine / checking / could not check states. Rules in `lib/referenceHealth.ts` with tests. Checked in a browser against a real backend.

## 2026-12-21 — Refresh lane F, part 21: weekly digest for notifications (board 27: M208; ADR-189)

- Settings → Notifications: each event can now go to the tray, to email as it happens, to **Weekly** (one email on Monday morning gathering everything held since the last one; the tray item stays) or off. It needs the owner's address, like Email. Migration 0102 adds `notifications.digest_pending`.

## 2026-12-21 — Home's lower half back to its original layout (lane A, owner revert)
- Latest, Most read this month, Series, Topics and the year strip are the original sections again: the `k-sech` section heads with their right-hand links, three plain Most read tiles, the Series stage cards (numbered part boxes, caption, progress line, segment bar) and the "Show all N posts" button under Latest. The new Most read cover cards with rank numbers, the new Series card and the `SectionHead` part are deleted with their styles, tile specs and the `compactCount`/`monthName` helpers; `seriesCaption` is back with its test.
- Kept: the Settings → Home order and default view, the status label in place of the "✓ read" pill, the container-driven post card on a phone, and the article descriptions on the Topics cards. Series cards use the one status label. Phone keeps the tight 24 px section spacing.
- Boards 1, 2, 3 and 18 carry a note; Board 3 still governs the /series page cards.

## 2026-12-21 — Status, due date, social card and calendar moves are journaled in their own transaction (plan §56; ADR-188)
- `docs.set_status`, `calendar.move_post`, `calendar.set_due` and `docs.set_social` send their journal row with the change (`note` in the body of the lifecycle, due and social routes, only with `x-assistant-run`); the document and the row commit together, and a row that cannot be written leaves the post as it was. Their Undo and Redo claim the row in the same transaction as the change they put back.
- One shared note type for every route that takes one: `api::journal_note::JournalNote` with `Noted<T>` (the plain body is unchanged) and `resolve`; `POST /admin/docs` now uses it too. The tool picks the row id, so a route that answers 204 still lets the tool name its row.
- Still two steps with the retry (ADR-168): records, series, settings, drafts made, tags, notes, reviews; each needs its own noted save.

## 2026-12-21 — Packs and agents screen (agent runtime, board 22)
- **Settings → Packs and agents** (`/admin/settings/packs`, `PacksPanel`, `lib/admin/packs.ts`), read only: every accepted contract as a card (tools with tier and effect, what it needs, memory scopes, the limits it sets), the outside servers with how each stands (ready, not used yet, can't be used, schema changed with the tools that stay off), the agents table (for you or visitors, packs, ceiling, steps), and any extra contract that was refused with why.
- `GET /api/admin/agent/packs` returns it (`infra/agent/catalogue.rs`, `AgentDomains::catalogue`); connector addresses are cut to scheme and host because the rest can carry a key. `agent_connect::Connectors::conditions` reports the state of each connector without waiting on a connection.
- Not built: the per-pack on/off switches on the board. Agents list packs across contracts, so switching one off would break the agents that name it; it needs its own design (what an agent does when a pack is off) before it is built.

## 2026-12-21 — Select anything, part 5: the tooltip in the Markdown view (AGENT-PLAN §64.1 S8)
- Selecting text in the Markdown view shows the same bar (Ask, Rewrite, Shorten, Expand, Fix tone, Suggest) above the lines. The selection is mapped through the codec: exact words inside one paragraph or heading, whole blocks for anything that would cut a fence, a `:::` directive or a list in half; no bar when the codec rewrites a block so it cannot be found in the text.
- The answer is a word-diff card under the lines (Suggest shows A, B and C), passes the directive linter first, and nothing is written until Accept. Accept inserts into the textarea through the browser, so ⌘Z undoes the whole answer; a range edited since the question marks the card stale.
- `TextProposalCard` is the shared card, moved out of the code project editor, which now uses it too.

## 2026-12-21 — Editor assist lane D, part 2: Make it visual and the visual pass (AGENT-PLAN §65.4 C2, C3; ADR-187)
- `POST /admin/ai/visual` (`api/ai/visual.rs`) asks the model for two or three layouts of a section as structured candidates. A layout is shown only if the renderer has nothing to say about it, every directive exists for posts, no card colour or callout tone is invented (`catalogue::choice_problems`), it is not the section itself and no page-only directive is in it; one more round is asked, with the reasons, when fewer than two survive. The model is a scripted closure in the tests.
- `POST /admin/ai/visual/pass` confirms, for the blocks the editor's own rules picked, at most three places (the rule of three) where a richer block would help, each naming a block that was sent. Both routes are listed in `infra/agent/admin_ops.rs` and `infra/audit.rs`.
- Make it visual: the Tools tab, the selection tooltip's Tools menu and the registry list "Make it visual" (selection or the section around the caret) and "Make the whole post visual". The card draws every layout live through the WASM renderer as a thumbnail with its name and note, "Preview full width" shows the chosen one at reading size, and the line under them says words kept and whether the accessibility and motion audit passed. "Use layout N" is off until both are clean and writes the layout over the section as one undo step; a draft that changed while the layouts were drawn is not overwritten.
- Visual pass: one quiet card in Checks. The editor's own rules (`lib/editor/visual.ts`: a list of label-and-text pairs, a paragraph of steps, a paragraph comparing figures) pick the blocks locally; the model confirms; each place is a before-and-after to use, skip or "Never suggest this" (remembered in this browser). A missing diagram and a missing cover are one line each. It does not add a check to the readiness bar, so a suggestion never lowers "ready to publish".
- Registry: a "Visual" group of three tools (`make-visual`, `make-post-visual`, `visual-pass`) with the new handlers `visual` and `visual-pass`; their `output` is `panel` and their instruction is advice, so the assistant's `editor.run_tool` reads them as advice and the `/ai` menu, which can only draw a composer answer, leaves them out.
- Each layout is checked against the section it replaces with the meaning check (sentences added and dropped, listed on the card) in place of the inline W1 word diff: a layout replaces whole blocks, and `aiSuggestion`'s rewrite machinery works on inline text only. Applying it is one undo step.
- `sectionAround` moved from the AI tab into `lib/editor/composeTargets.ts` so the AI tab and Make it visual share one definition of a section.

## 2026-12-21 — Select anything, part 4: image, table and directive actions (AGENT-PLAN §64.1 S5 to S7)
- Selecting an image shows Alt text, Caption and Describe for a screen reader. Alt text and the description open a card under the image with what is there now, what is proposed, Tweak and Use as alt text (⌘↵); it says plainly that the model reads the file name and the text around the image, not the picture. Caption writes an italic line after the image through the composer card.
- A selected table shows Summarise, Add a column, Sort ▾ and Turn into ▾. Sort is exact: any column, either way, numbers compared as numbers, empty cells last, the header row kept, one undo step, no model (`sortOrder` in `lib/editor/blockActions.ts`). Add a column asks what it should hold and shows the whole table back as a card that lists any cell it dropped.
- A selected directive block shows Change variant ▾ (a callout's tone), Turn into ▾ and Fix its arguments. Turn into reuses the conversion catalogue's exact conversions with their preview and falls back to the Make-block list for blocks the catalogue does not convert. Fix its arguments applies the renderer linter's rule fixes first (one undo step) and asks the assistant only for what is left (`planDirectiveFix` in `lib/editor/directiveFix.ts`); its answer is linted again before the card.
- `components/editor/BlockActions.tsx` holds these bars and menus; the tooltip passes the modes through. `session.imageAssist` is the alt-text state machine, `draftAlt` now shares `imageContext` with it.

## 2026-12-21 — Agent insights, part 2: Library card, admin home strip, Settings switches (AGENT-PLAN §38)
- The Library's suggestion card (board 23) now reads the engine's `library` surface: stale draft, ready to schedule, missing summary or cover, orphan post, publishing gap. It works with the assistant off. "Not now" dismisses a card for as long as it stays true. `api/ai/brief.rs`, `POST /admin/library/brief` and its client are deleted; `AiFeature::Brief` stays (its key was stored first) and now only governs the model's wording, retitled "Insight wording" in Settings → AI.
- New detector `ready_draft`: a draft edited in the last 14 days, 600+ words, with a summary.
- Surfaces are per detector: Articles shows all, the Library shows the writing worklist, the admin home strip (new, `InsightStrip`) shows operations and site health (backup age, AI spend, alt text) and is not drawn when there is nothing to point out.
- Settings → Insights: one switch per check saved at once, the 30-day acted-on count, and an offer to switch a check off when under a tenth of its cards were acted on. The assistant reads the cards and the checks (`insights.list`, `insights.checks`).
- Fixed: the route had no `seen` state, so the screen's "shown" call failed with 400 and the acted-on rate never had a denominator; the three cards were also not "one per check first" because `top` re-sorted the choice. Action links point at routes that exist (`/admin`, `/admin/tools`, `/admin/new`).
- Fixed: a clippy error in a test helper in `api/auth.rs` that was red on master.
- Board 38 now draws the Library card, the strip and the Settings screen (E, F, G).

## 2026-12-21 — The assistant's journal row is written in the document save's own transaction (plan §56; ADR-185)
- `docs.replace_text` sends its journal row with the save (`note` on `POST /admin/docs`, only with `x-assistant-run`); `ContentRepository::upsert_noted` writes the document and the row in one transaction, so a change never exists without its row, and a row that cannot be written means the draft is left as it was (the tool answers "failed" and nothing changed).
- Undo and Redo of such a change claim the journal row and add the inverse in the same transaction as the words they put back (`ChangeNote::TakenBack`); a press that finds the row already claimed fails the save, so the words are never put back twice.
- Still two steps (change, then row, with the retry from ADR-168): the assistant's tools for records, series, settings, drafts made and status changes. Each saves through its own repository, so each needs its own noted save to follow.


## 2026-12-21 — Edit with AI, the surfaces that had no screen, part 1: tag descriptions and an idea edit form (lane C, AGENT-PLAN §65.3 E1; ADR-190)
- Tags can have a description (migration 0103 `tag_descriptions`, additive; at most 280 characters; empty means none). Settings → Tags shows it under each tag with Add/Edit, an in-place editor with "Edit with AI" and Save; selected tags can be described in bulk (one call each, "Accept N, save"; a rename in the same run still asks first). A rename or merge keeps the description with the surviving tag.
- Readers see it as the lede under the Articles list when it is filtered by that tag (`/writing?tag=`); `GET /tags/descriptions` is public, `PUT /admin/tags/description` is the owner's.
- `EditKind::Tag` now allows `name` and `description` (backend test: the tag fields and limits).
- The Calendar's ideas lane has an Edit button per idea: an in-place form for title, topic, target date and note with "Edit with AI" on title and note (no backend change; `PUT /admin/ideas/{id}` already existed).
- Board: new section "5c. Admin · Edit with AI · surfaces that had no screen" in `docs/redesign/EditorAssist.dc.html` (5c-1 tags, 5c-2 ideas; the digest note and the cover brief are drawn when they are built).
- Checked in a real browser (model route mocked, real backend and DB): described a tag, described two in bulk, read the sentence on `/writing?tag=`, edited an idea's note and date.

## 2026-12-21 — Edit with AI on admin lists, part 3: many at once (lane C, AGENT-PLAN §65.3 E2)
- Select rows and give one instruction: `BulkEditWithAi` + `useBulkEdit` make one call per item to `POST /admin/ai/edit-fields` (three at a time, at most 20, on the fast model; the card says "3 calls · fast-model"), show a diff per row, and each row is Accepted or Skipped; "Accept N, save" writes only the ticked rows. A failed row offers Try again; a row the model left alone says "unchanged"; a refused field says why and stays as it is.
- Wired into Tags (a rename: one preview and one confirm, then each change goes through the existing tag change), Glossary, Redirects, the Ideas lane on the calendar, Settings → Topics (accepted rows go into the draft, kept with the Save bar) and the References fold of the editor (accepted rows go into the draft; "Edit all with AI").
- The row state machine is a pure reducer (`lib/admin/bulkEditState.ts`, 9 tests: partial acceptance, skipped rows never saved, stale rows counted, retry).
- Checked in a real browser (model route mocked): Tags, Glossary (desktop and phone), Topics, Redirects, Ideas, References.
- New board section for this lane: "5b. Admin · Edit with AI · every state" in `docs/redesign/EditorAssist.dc.html` (waiting, applied with Undo, nothing to change, refused field, no key, failed, rows arriving, phone), added with part 1.

## 2026-12-21 — Refresh lane F, part 20: signed-in devices (board 31: M207; ADR-185)

- Settings → Your account lists the devices signed in as you (browser and system, how it signed in, its network, when it was last seen), marks this one, and ends any other with one click; the ended device stops working at its next request.
- Every sign-in is now a `sessions` row (migration 0100) and the token carries its id; "Sign out everywhere" ends every row too. An older token joins the list the first time it renews.

## 2026-12-21 — Workflows settings screen (agent runtime, board 28)
- **Settings → Workflows** (`/admin/settings/workflows`, `WorkflowsPanel`, `lib/admin/workflows.ts`): list of saved routines with an on/off switch, Run once now, Edit, Delete, the auto-disabled banner and a run history that opens the thread. The editor takes a name and description, a trigger (manual, schedule with an IANA zone and a live "next five" preview from the preview route, or event), missed-run and overlap choices, agent and notify steps, and per-run and per-month dollar caps; the server's problem list shows after a failed save.
- The "routine turned itself off" notification now links to the new page (`/admin/settings/workflows`).
- Not built yet (still unticked in AGENT-PLAN §45): canvas, dry run, runs calendar on the Calendar, starter library.

## 2026-12-21 — Site health board (admin lane, ADR-184, M354)
- **M354.** `/admin/health` (Library › Site health): one list of what needs care, each row with its fix button: broken links (Fix), missing alt text (✦ Suggest), series gap (Open), untouched for N months (Review), no cover (Add cover) and no backlinks (Link). A row with one page behind it goes straight to that page; otherwise it opens the pages, each with Ignore. Linked from the Library aside's Site health panel and the Author tools content-health card.
- Rules are `domain/site_health.rs` (pure, 10 unit tests); `GET /api/admin/site-health` gathers the facts and applies the owner's settings. Severities: error (broken links), warning (alt, series gap, untouched, no cover), info (no backlinks, hidden behind "Show suggestions"). The threshold (3 to 36 months, 12 by default) and the per-page ignores are one `site_health` settings blob: no migration; ignores stay until restored ("Ignored (n)" › Restore). Registered for the assistant: `health.site` read, `PUT /admin/site-health/settings` planned T2.
- Ignoring answers at once on `useOptimisticAction` (M358) and comes back with "Couldn't save. Try again" if the server refuses.
- ✦ Suggest (per row for alt text, and "Suggest fixes" for everything showing) opens the assistant with the batch as its prompt; the assistant's proposals land in the Inbox deck (M279). The deck can only answer what the assistant proposes, and the assistant has no write tool for body text or alt text yet (T1 writes are planned), so today it proposes in words and for fields it can edit; nothing on the board writes a page itself.
- Deviations: rows are in severity order (errors first), not the tile's sample order; a series gap is "a part not published while a later one is", since series part numbers are always gap-free in the database; no-cover/untouched/no-backlinks judge posts only.
- Fixed M351's field-keyboard test on master: the calendar feed address and the editor's sign-in passphrase now use `fieldProps`.
- Fixed a merge slip in `parity/refresh/specs.mjs` that had folded the M353 tile spec into M347's.
- Tile spec M354 passes (dark, light).

## 2026-12-21 — Editor tools: Clarity pass, Style pass, Consistency, Define this term, Transition (lane F, AGENT-PLAN §64.3, §65.2 G2)
- Clarity pass and the whole-post Style pass: local rules flag long sentences, passive chains, undefined acronyms and jargon (`lib/editor/clarity.ts`, `styleChecks.ts`); one structured request carries only the flagged paragraphs; `lib/editor/flaggedPass.ts` rejects an answer that loses a number, a code span or a link target (or grows past 2.5x) and the rest appear as W1 block diffs. The toast says grade before and after, facts kept and how many were rejected.
- Consistency is deterministic (no model): the same thing written two ways becomes small diffs, the glossary spelling wins.
- Define this term looks the glossary up first (`lib/editor/glossaryTerms.ts`); an existing entry is shown with "Open the entry" and "Insert it as an aside", a new term gets a model definition with "Add to the glossary". Transition writes the bridge when the caret is in, or a selection reaches, a heading (`lib/editor/sections.ts`).
- The Harper ignore list moved to `lib/editor/ignoredIssues.ts` so Harper, the style checks and the passes share one list.
- The assistant's `editor.run_tool` no longer takes a whole-post shortcut for tools that need a quote.
- Board `EditorAssist.dc.html` gains four sections: "Editor · title and hook lab", "Document · share preview", "Editor · tool results" and "Settings · AI · voice, and Checks · missing arguments". Their code lands in the next lane F changes.

## 2026-12-21 — Calendar extras, part 1: goal, plan, due dates, ideas, year (board 32; ADR-158)

## 2026-12-21 — Select anything, part 3: code actions in fences and code projects (AGENT-PLAN §64.1 S4)
- Selecting code shows a code bar: Explain, Add comments, Add a test, Tighten, Convert ▾ (eight languages) and Fix this error, plus Suggest and Ask about this. Selection kinds (text, code, image, table, directive) come from one pure function, `lib/editor/selectionActions.ts`, which the next parts extend.
- Edits in a fence are W1 diffs (text content, not rich text). Add comments is checked: if the code lines changed besides comments the card says so. Explain and the other prose-about-code tools are checked against the selection: a quoted snippet that is not in the code is listed on the card ("Quoted but not in your code", W13).
- Fix this error is prefilled with the last error the runner reported for that block (`lib/runnerReport.ts`, stored per post and block for 24 hours, written by `lib/runnableBlocks.ts` when a run finishes) or takes a pasted error.
- A code project's text area has the same bubble: ✦ Explain (asks in the AI tab with the lines quoted verbatim), ✦ Add comments, ✦ Tighten, ✦ Fix this error (a paste box). The answer is a diff card under the file with Accept, Reject and Try again; lines edited since the answer make it stale. The area reaches the assistant through `editor.storage.bridge.codeAssist`, as it has no session of its own.
- `useComposer.run` takes an optional `verify` that adds notes to the card; `runTool` takes an explicit range.

## 2026-12-21 — Calendar extras, part 1: goal, plan, due dates, ideas, year (board 32; ADR-158)

## 2026-12-21 — Refresh lane F, part 19: passkeys (board 31: M256 with M207; ADR-182)

## 2026-12-21 — Refresh lane F, part 19: passkeys (board 31: M256 with M207; ADR-183)

- Settings → Your account: "Add a passkey" (asks for the passphrase, then the device's own prompt), the list of passkeys with when each was added and last used, and Remove.
- Sign-in: "Use a passkey" under the passphrase button on browsers that support it; failures count against the same lock-out. The form also carries a hidden username field so a password manager files the passphrase under this site.
- Backend: a pure WebAuthn verifier (ES256, one relying party, attestation none) with nine tests, a `passkeys` table (migration 0099) and `/auth/passkey*` and `/admin/passkeys*` routes, all classified for the assistant as not its to call.
- Backend: a pure WebAuthn verifier (ES256, one relying party, attestation none) with nine tests, a `passkeys` table (migration 0098) and `/auth/passkey*` and `/admin/passkeys*` routes, all classified for the assistant as not its to call.

## 2026-12-21 — References: "Suggest more" is verified, explained and budgeted (R2; lane B; ADR-182)
- `infra::reference_suggest`: arXiv/OpenAlex candidates are fetched through the hardened fetch and kept only when the page's title matches the index's; a 401/402/403 page is kept and marked paywalled ("Add anyway" / "Skip"). A `TextModel` port (real `ConfiguredModel`, scripted fake in tests) writes the relevance line, quote and paragraph for each candidate; it can drop candidates but never adds one, and a quote that is not verbatim in its paragraph is discarded. No key or a failed call: verified results come back bare with a note.
- Daily search budget: kind `reference-search` rows in `ai_calls`, counted per UTC day and recorded before the search runs; limit `reference_searches_per_day` in `ai_features` (default 20, Settings → AI "Reference searches per day"); refused with the reason (403 `AiPaused`). DB test for the gate.
- Suggest more card: header line "Searched arXiv, OpenAlex · 10 results kept of 10 · budget 1 of 20 searches today", "Supports “quote” (¶ N): why", Add / Add and tie to ¶ N / Not relevant (remembered per post in the browser, "Show N hidden", "Forget what I hid").
- Checked in a browser with the real network (no model key: results, header line and the no-model note; Not relevant; Add).
- Not done: official docs, RFCs and talks as sources (no general web-search backend; the owner picks a search API).


## 2026-12-21 — One selection menu in the reader (reader lane, ADR-181, M346)
- **M346.** Selecting text opens one menu, `components/ui/SelectionMenu.tsx`: Highlight · Note · Ask ✦ · Quote, and "⋯" for Copy link, the Violet and Green highlights and Define (when the selection is a glossary term). It replaces the separate bubble (three swatches, Note, Define, Copy link, Share quote; `.ed-bub` deleted). Highlight is yellow and `H` still does it; Note highlights and opens the note; Quote opens the quote card as before.
- Ask ✦ opens the reading companion with the passage already picked (`OPEN_COMPANION_EVENT`, `ReadingTools`); it is hidden while AI is off and disabled with its reason while answers are paused.
- Order and overflow are `lib/selectionMenu.ts` (`arrangeActions`, tested): the same order wherever the menu is used, and an action a surface lacks closes the gap. On a touch screen the menu sits under the selection past the system handles (the native callout sits above), and its buttons are 44px tall.
- Deviation: the editor's selection bar is lane D's AI composing bar (Ask first, rewrites, Make block, Tools) and has no highlight, note, quote or link, so it is unchanged; it already puts Ask first. The component takes any subset in the shared order for when it adopts it.
- Tile spec M346 passes (Ask lit is the hover state; the accent is the post's topic colour, not the board's orange).

## 2026-12-21 — Agent insights on the Articles page (AGENT-PLAN §38, ADR-178)
- New crate `agent-insights`: the detector trait, finding lifecycle (new, seen, snoozed, dismissed, done), ranking by value × confidence × freshness, per-detector switches and acted-on rate, and a verifier that refuses wording whose numbers or “quoted titles” are not in the facts. It knows nothing about posts.
- Migration 0097 adds `insights`, `insight_events` and `insight_prefs` (additive). A finding is one row named by detector + subject, so the same finding updates in place, a dismissal is remembered while it stays true, and a snooze ends at its date.
- Eight detectors in `infra/insights/pack.rs`, each a pure function over one prepared input with a fixed sentence (works with the assistant off): stale draft, missing summary, missing cover (only when most posts have one), missing alt text, orphan post, publishing gap (needs five posts, lowers confidence on short history), backup age, AI spend against the cap.
- Owner-only routes: `GET /admin/insights`, `POST /admin/insights/refresh`, `POST /admin/insights/{key}/state` (snoozed, dismissed, acted), `GET /admin/insights/prefs`, `PUT /admin/insights/prefs/{detector}`. An hourly worker keeps the rows current.
- Optional wording by the model behind `AiFeature::Brief`, after each run, for the three top cards only; kept when the verifier passes, and a 429 on the free key is waited out (20, 45, 70 s) instead of failing.
- Articles: the Insights panel shows the owner's cards (severity colour, state, Why with each fact and the query behind it, Snooze, Dismiss, Refresh, "Not enough data yet", "Nothing to point out"). Visitors keep the reading insights from their own history. Board `Refresh38-Insights.dc.html` draws it.
- Home: removed a leftover `max-width: 1100px` rule that restyled the series cards (M350 says cards follow their container); `containerCards.test.ts` passes again.

## 2026-12-21 — The session never eats a draft (board 33 M355; ADR-176)
- `POST /auth/renew`: a still-valid token for a fresh one (an ended or signed-out-everywhere token is refused as before). The token comment no longer says there is no refresh flow.
- The editor warns five minutes ahead ("Signed in for 5 more minutes · Stay signed in", which renews), and when the session ends, or a save is answered 401, a "Sign in again" dialog opens over the editor with "Your draft is kept: N words, saved HH:MM". Nothing navigates; autosave pauses; after sign-in the refused save is retried.
- Deviations: the sheet has a visible "Passphrase" label (the board draws a bare field); amber is the theme's `--warn`; only the editor mounts the guard.

## 2026-12-21 — Saved routines: workflows with schedule, event and manual triggers (plan §45, ADR-182)
- New crate `agent-workflow` (no IO): the definition (`manual`, `schedule`, `event`; `agent` and `notify` steps), its checks, a hash, five-field cron in an IANA zone with bundled time zone data (spring-forward and fall-back tested), and the missed, overlap and three-failures rules. 22 table tests.
- Migration 0098: `agent_workflows`, `agent_workflow_versions`, `agent_workflow_slots` (a unique key per due time or event, claimed with `for update skip locked`).
- `infra/agent/workflows.rs` (store, slot making, the claim pass, finishing, the events consumer) and `api/agent_workflows.rs` (list, preview, save, enable, disable, run now, delete under `/admin/agent/workflows`, and the worker that ticks every 15 s). A step runs as an ordinary owner run in its own conversation titled "Workflow: name".
- `post.published` (by save or by the clock) and `comment.created` events are appended in the same transaction as the change.
- A routine that fails three times in a row switches itself off with the reason and a tray notice (`workflow_disabled`); a notify step shows as `workflow_notice`.
- Tests: 9 against real Postgres (versions, schedule slots, missed, overlap, cancel old, auto-disable, events once, restart).

## 2026-12-21 — Admin interaction parts of board 33: instant actions, one date picker, the right keyboard, pull to refresh (lane F, ADR-174, M358, M353, M351, M344)
- **M358.** `useOptimisticAction` (`lib/optimistic.ts`, tested rollback, per-item queue): like and reactions, unpinning a card, a conversation's pin/rename/archive, Inbox Accept/Discard, series and wiki reorder answer at once; a refusal puts the item back and shows "Couldn't save. Try again" (`RefusedNote`, tile M358). Deleted the Like `busy` flag, the Inbox `busy`/`problem` state and the reorder rollback code. "Save" has no server call to refuse (saved posts are kept in the browser), so it is not on the hook.
- **M353.** `DateTimeField` is a field you type in ("tomorrow 9:00", `lib/naturalDate.ts` with tests), a chip with the chosen value, the time zone written out, presets (Today, Tomorrow, Next Tue; Today, Yesterday, A week ago for a look-back field) and a month sheet (popover on a desktop, bottom sheet on a phone, Monday first as drawn). New on the Library ("Changed since") and Analytics ("Since" → `range=Nd`, backend `ReaderRange::Days`, 2 to 730, tested). Deleted the native date/time input styles in `_admin.scss` and `formatScheduleDisplay`.
- **M351.** `lib/fieldKinds.ts`: `fieldProps(kind)`/`areaProps(kind)` on all 152 inputs and textareas (text, name, email, url, slug, number, decimal, search, code, chat, secret, password, honeypot); a test fails for any field that skips it.
- **M344.** `PullToRefresh` (✦ mark as the spinner, touch only, `overscroll-behavior-y: contain`) on the Analytics live feed, the Library and the Inbox; a "Refresh" button for mouse and keyboard; a test fails if any other screen uses it.
- Tile specs M353 (presets) and M358 (refused row) pass; M351 and M344 have no static tile to compare.

## 2026-12-21 — Refresh lane F, part 18: welcome email and live health on the status page (board 31: M253, M257; ADR-176)

- Newsletter: a subscriber who confirms gets one welcome email (the site's three best posts, how often mail comes, one-click unsubscribe), queued in the same transaction as the confirmation so it cannot be lost or sent twice. The Settings preview and the assistant's test send know the new "Welcome" template.
- Status page: a Live health panel shows Site, API and Database answer times, the dot beating once for each fresh reading like Analytics' live dot; it pauses while the tab is hidden and greys out when the API does not answer.

## 2026-12-21 — ⌘K answers under the Ask row; the Library tells the assistant what is selected (plan §67, board 20)
- ↵ on "Ask: …" in All no longer moves to the ✦ Ask tab: the answer appears under the row with the pages it used as chips and "Open in panel →"; ordinary results stay below. ⇥ opens that conversation in the docked panel while an answer shows (otherwise it still cycles scopes; the footer says which). Sources come from the answer itself, matched to the site's search index (`lib/agent/sources.ts`): pages it links to, then pages whose full title it quotes; a name that is not a page is never shown.
- The Library puts its selection in the assistant's "Looking at" chip ("2 selected: “A”, “B”"), and clears it with the selection or when the page closes.
- Not done: nothing here has been run in a browser yet (unit tests and type checks only).

## 2026-12-21 — Reader lane, board 33 part 3: Cite this post and copy it as Markdown (M347, M348; ADR-175)
- End bar: **Cite ▾**, one button with a small menu: Copy link, Copy as BibTeX, Copy as APA, Copy Markdown link, Copy post as Markdown. The last choice is remembered per browser and marked "last used". Formatters are `lib/citation.ts` (tested): the site is the group author, the address is the canonical one (never the page's `#section`), BibTeX escapes `& % $ # _`, APA uses "n.d." for an undated post.
- `/writing/<slug>.md` serves the post's own Markdown (its title as `#`, then the body as written): API route `GET /api/posts/{slug}/markdown` (`content::get_post_markdown`) and a Next rewrite, so it works the same behind Caddy (which already sends `/writing/*` to Next). Published posts only: a draft, a page, a wiki page or an unknown slug is a 404; a retired post is 410. It sends `X-Robots-Tag: noindex` and `Link: <post>; rel="canonical"`. "Copy post as Markdown" fetches that URL, so the file and the button never differ.
- "Copy as Markdown" is also a tool in the reading pill and a row in the phone's contents sheet (the reader has no "⋯" menu; its tools live there).
- Deviation: master's References has no BibTeX/APA formatters to mirror (references are plain links), so these are new in `lib/citation.ts` and can be reused for references later.

## 2026-12-21 — Editor assist lane D, part 1: conversion matrix in the catalogue, meaning check on the composer card (AGENT-PLAN §65.4 C1, C4; ADR-173)
- The conversion matrix moved from `convert.ts` into the render crate's directive catalogue (`catalogue/conversions.rs`): shapes, which conversions are exact and which need the model, what each gives up, and the colour and tone vocabularies. `frontend/lib/editor/catalogue.generated.json` is generated from it and a test fails when it is stale (`UPDATE_GENERATED=1 cargo test -p genuine-render catalogue`); `convert.ts` reads it and its own copy is deleted. A code fence and a one-file code project now convert both ways with no model.
- "Turn into" in the Block tab is the board's menu (Exact · no wait, Asks the assistant, a line on what each conversion gives up) and now also covers paragraphs and code blocks.
- The composer card checks every replace result against the text it replaces: dropped and added sentences are listed, "Keep it" puts one back, "Try again, keep every sentence" asks again, "Accept anyway" takes it. Accept is off until the renderer reports nothing and `lib/editor/audit.ts` (alt text, motion without `prefers-reduced-motion`, colour literals; only what the answer adds) is clean. The old "Insert anyway" on a renderer problem is gone.
- `render::catalogue::choice_problems` and `page_only_directives` (used by Make it visual next) reject an invented card colour or callout tone and a page-only directive in a post.
- Board `EditorAssist.dc.html` section 7: visual pass in Checks, split into a series (proposal, made, too short), and the working, failed and nothing-to-do states with phone frames.

## 2026-12-21 — Assistant inbox: an "out of date" mark (plan §21)
- The Inbox asks each waiting change's tool whether it can still be made (the tool's own `preflight`, the check run before the Allow card). A change that cannot (the passage was edited since the assistant read it, the post is gone) is greyed, tagged "Out of date" with the reason, and offers only Discard; it is left out of the one-by-one deck. The jobs tray does not run the check (it is read every few seconds). Not built: items from background runs or Claude Desktop, "Stage in editor" for a published post.

## 2026-12-21 — Phone in landscape and the tablet tier (board 33 M342, M343; lane C, ADR-173)
- Landscape phone (844 × 390, `$landscape-phone`): the header is 36px (35 + its rule) with tier two at 32px; a reading page drops tier two and the header slides away on scroll as on a portrait phone; content, the header and the reading pill keep clear of the left and right safe areas; the Contents sheet and the Graph's selected page are panels on the right edge instead of bottom sheets; the Graph canvas fills the short screen. The reader keeps its 680px measure (it is one column at this width).
- Tablet tier (761–1100px, `$tablet`, `TABLET_QUERY`): the reading body is 18px (was 19px); Discover's rail is a 70px strip that opens one 300px column and closes again (`OneRailLayout`); Home's Latest and the other card grids were already two a row at these widths (M350's container cards), nothing to change.
- Deviations: the M343 tile draws a strip of three icons (⌕ ≡ ▤) without saying what they open; the strip is a single "Pages" button that opens the page's rails stacked in one column, on Discover only. Graph, Wiki, Series and Writing keep their present tablet layouts until each is asked to use `OneRailLayout`. Both tiles are layout diagrams, so there is no `parity:tiles` spec; checked at 844 × 390 (touch) and 820/1000 wide in a browser run and with `npm run review` on Discover.

## 2026-12-21 — Edit with AI on admin forms, part 2: topic, glossary and site text (lane C, AGENT-PLAN §65.3 E1)
- The same card (`components/admin/editAi/EditWithAi`) on Settings → Topics (an open topic's label and description), the Glossary form (term and definition, for a new term and an edit) and Settings → Site (tagline, which stays a draft until the Save bar). Each hands only the ticked fields to the page's own setter; the page's Save keeps them.
- The card is not a `<form>`: it sits inside the series and glossary forms and Enter in its field would otherwise submit them.

## 2026-12-21 — Calendar extras, part 4: private calendar feed (board 32, M331; ADR-177)
- `GET /api/calendar/{token}.ics` serves what is live, scheduled and due as an iCalendar file a phone calendar subscribes to. Only the current token reads it (anything else is a 404); replies are private and noindex.
- `GET /api/admin/calendar/feed` makes the link on first use; `POST /api/admin/calendar/feed/token` replaces it and the old one stops at once. The token is kept in `site_settings` under `calendar_feed`, so no migration.
- The Calendar's header has "Subscribe": the `webcal://` address, Copy link, Open in Calendar and New link (asks first, since calendars on the old link stop updating).
- Both admin routes are excluded from the assistant's tools (`admin_ops::EXCLUDED`): the link is a bearer secret.
- Checked against the real backend and database: the file lists live posts with their address, a scheduled post, and a due draft as an all-day event; a wrong token and a missing `.ics` suffix are 404; the same link comes back on every read; a new link kills the old one.

## 2026-12-21 — Calendar extras, part 3: push back, spread a series, newsletter days, empty month, phone, editor due date (board 32; ADR-171)
- Push later ones back (M339): on the day card, "Push this and later posts back…" by 1 day, 1 week or 2 weeks, lists exactly what moves (old time → new time) first; one Undo reverts all, and a failure part-way puts the moved ones back.
- Spread a series (M338): a series with two or more drafts offers "Spread “name”…": one part a week on that week's best slot (off a day with a post), plan shown first, one Undo.
- Newsletter days (M330): the digest's send days (weekly or monthly, from Settings → Newsletter) show as ✉ Digest on the month and as a block in the week; scheduled posts that email subscribers carry a ✉; the day card says when the digest goes out.
- Empty month (M337): a future month with nothing in it offers "Plan <month>" (the Plan the month rule) and "New idea".
- Phone (M336): the month is dots, the day card under it is the agenda; the week is a day strip with the picked day's hours; "Schedule here" on each draft replaces dragging.
- The editor's Document tab has a Due date for a draft (M321), stored in `metadata.due` and kept or cleared on save.
- Left for the next PR: the private calendar feed (M331), which needs a backend route and a token setting.

## 2026-12-21 — Assistant: undo keys, remembered notes in the journal, due dates (plan §56; ADR-168)
- Undo and Redo send an `Idempotency-Key` (new `action_journal.undo_key`, migration 0095): pressing again with the same key after a lost answer returns the first press's row instead of undoing twice or saying "already taken back"; a key is never accepted for another change. The page repeats the same key once on a network failure.
- A crash between putting the words back and writing the journal is covered by a test: asking again finishes the undo.
- `memory.remember` now writes a journal row: Undo moves the note to the Memory page's Trash unless the owner edited or pinned it since; Redo brings it back. No assistant tool is left without a journal row.
- `calendar.set_due` (T2): sets or clears a draft's due date through the Calendar's own route; Undo puts the old date back unless it changed since. (Another thread's due-date route had no decision in the assistant's catalogue and failed the router test; it is now planned and built.)
- `journal::record` retries a failed write twice with the same row id. Not done: the row inside the save's own transaction; the document save spans several repositories, so it needs the save use case on a unit of work first.


## 2026-12-20 — Claim extractor, link syntax and own-site link checks (W3 P2; lane E; ADR-170)
- `render::claims`: a deterministic extractor finds the sentences that state a figure (percent, multiplier, unit, money), a date, a version, a "studies show" appeal, a quotation of five words or more, or an absolute, with the addresses each one cites. It runs on every render in the editor (WASM `RenderOut.claims`) and will run on the server for the claim index. Table tests per kind; a half-typed-Markdown test proves it never loops or panics.
- `render::claims::evidence`: compares a claim with the plain text of the page it cites and answers supported / unsupported / contradicted / unverifiable with the page's own sentence; login walls, paywalls and script-only pages are unverifiable. An eval set of known claims (`crates/render/tests/fixtures/claim_eval.json`) runs in CI. Not wired to a route yet.
- Checks tab: the unsourced-claim note now names the kind (figure, date, version, study, quote) and the old `claimIn` regex is deleted; new warnings for a link that never parsed (`[text] (url)`, a space in the address, a missing `)`), an address with no scheme (`www.example.com`), and a link to your own page that does not exist (error) or is still a draft.
- Board: `EditorAssist.dc.html` sections 8 and 9 draw the claims card, the code-block results and Test all blocks, the fix card, the report and inbox rows, and the empty, reading, failed, off and phone states for what follows.

## 2026-12-21 — Reader lane, board 33 part 2: reading fonts in Aa (M345; ADR-170)

## 2026-12-21 — Refresh lane F, part 17: board 31 first batch (M251, M252, M254, M255; ADR-174)
- 404: the "Search the site" field (Enter opens Discover with the question) sits above the close matches, which are now captioned "Close matches for /path"; the old Search button is gone. The 500 page links to "Site status →".
- TIL: a search field and a chip per topic that has notes (shown when more than one does); a note that a published post links to with `[[slug]]` shows "Grew into a post →" to that post.
- Guestbook: you can reply under a shown note from the guestbook screen ("Use as reply" takes the AI draft into the box); visitors see the reply under the note, drawn as on board 31. Migration 0096.

## 2026-12-21 — Calendar extras, part 2: week with hours, drag feedback, quick add, hover preview, checks, list search (board 32; ADR-167)
- Week view is a time grid (M329): seven columns from 07:00 to 20:00, the readers' best slots as green bands with their lift, posts as time blocks (overlapping ones side by side), ideas and due drafts in an all-day row, a line for now. A scheduled block drags up, down and across days, snapping to 15 minutes; Up/Down move a focused block by 15 minutes (Shift an hour), Left/Right by a day. The old tall one-row week is removed.
- Drag feedback (M328): the pointer shows the time and the slot's lift before you let go, in the week ("Thu 10:00 · best slot +18%", amber "Already past" where a drop is refused) and on the target day in the month ("10:00 · +18%"). Undo stays on the toast.
- Quick add (M327): click an empty day to schedule a draft there (typeahead), note an idea, or start a post due that day (`/admin/new?due=YYYY-MM-DD` now sets `metadata.due`). In the week, click an empty spot.
- Hover preview (M333): rest on a post for 400 ms for its cover, time, checks and, once live, its reads in 30 days. It opens beside the day, never over it.
- Checks before it goes out (M334): a scheduled post that lacks a summary, topic, tags or cover alt text gets an amber "⚠ n to fix" on its day, a "Fix in the editor" note on the day card, and scheduling one says what it still needs on the Undo toast. It uses the editor's own `missingBeforePublish`.
- List view (M335): grouped by week with the shared search field and chips for Scheduled, Live, Draft due and Ideas.

## 2026-12-21 — Run summaries expire after a year, and a proposing agent must read a scope (plan §49, §66)
- `retention::trim_summaries` deletes the row of a finished run a year after it ended, once its step log is gone (30 days) and no child run names it; the daily job runs it after the step trim. The Undo journal already shrinks by its own setting (Settings → AI).
- `agent-domain`: an agent that may propose memories but reads no scope is refused at load, because its proposals had nowhere to go.
- Tests: run summaries against real Postgres (1), the load check (1).

## 2026-12-21 — Reader lane, board 33 part 2: reading fonts in Aa (M345; ADR-166)
- Aa > Font is four cards (Sans, Serif, Mono, Clear) as the board draws them, with Letters and Words as two small 0 / + / ++ switches under them. Clear is Atkinson Hyperlegible (already self-hosted for Comfort > readable font); Serif is now Source Serif 4 instead of Georgia (self-hosted woff2, `public/fonts`, OFL licence beside it).
- Letter spacing steps are 0, 0.02em, 0.05em; word spacing 0, 0.08em, 0.16em (under WCAG 1.4.12's 0.12em and 0.16em). They apply to prose (`.px`) and the editor's writing surface; code keeps its own spacing. The choice joins the reading presets; a preset saved before this gets the defaults for the two new settings, so it still matches.
- Nothing loads for readers who do not pick a face: the `@font-face` rules cost nothing until text uses them, `font-display: swap` never holds the text back, and the Aa cards are drawn in stand-in faces (Georgia, Verdana as the board does), so opening Aa fetches nothing either. Mono stays the site's mono (JetBrains Mono), so no new file.
- Tile spec M345 (`frontend/parity/refresh/specs.mjs`) with a wide tolerance: the board's stage lets a long caption widen a card, the app's panel column wraps it.

## 2026-12-21 — Graph as a list (board 33 M352; lane C, ADR-174)

## 2026-12-21 — Graph as a list (board 33 M352; lane C, ADR-166)

## 2026-12-21 — Graph as a list (board 33 M352; lane C, ADR-172)
- A Graph | List switch above the centre column (`?view=list` in the address): the pages the canvas would draw, grouped by topic ("Rust · 6"), each row with its link count, sorted by links, title or newest. The find box, topic and link-kind filters and Hide read apply to both views; an empty result offers "Clear filters".
- Keyboard and screen readers: rows are buttons with one tab stop and arrow, Home and End movement; each filter or sort change is announced ("30 pages in 4 topics, sorted by links"). A row opens the same inspector as a node does; on a phone that is the bottom sheet and Back closes it.
- Phone: rows are 44 px tall and titles wrap; the small switch and sort get a 44 px hit area. The topic and link filters (hidden on a phone's legend) are a "filters" disclosure in the list.
- Deviations: the board draws the sort as one span "sort: links ▾"; the app's is the site's Select (a button and a chevron), so `parity:tiles` reports that one item (all other boxes, styles, copy and pixels match, dark and light). The "filters" control is not on the tile. Rows are 44 px tall on a coarse pointer instead of 28.
- The list view is covered by the M352 tile in `parity/refresh/specs.mjs` (it is a tile on Refresh33, not a board of its own, so `parity/screens.mjs` has no screen for it).

## 2026-12-21 — Edit with AI on admin forms, part 1: the endpoint, the shared card, Series and Document (lane C, AGENT-PLAN §65.3 E1)
- `POST /admin/ai/edit-fields` (`api/ai/edit_fields.rs`): one generic endpoint typed by the closed `EditKind` enum (`domain/field_edit.rs`: document, series, topic, glossary term, idea, reference, redirect, site text, tag), each kind with its own list of editable fields and a shape per field (line, paragraph, lines, tags, one tag, site path) with the length and format limits. Fields outside the kind's list are refused on the way in and ignored on the way out, so a password, key or token cannot be sent or returned; a test serialises the AI and embedding settings with their keys set and asserts every secret field name is outside every kind.
- The answer is structured (a JSON object of field values), each value is checked against its field's shape, and a value that fails goes back to the model with the reason (up to two repairs); what still fails is returned as `rejected`, never as a proposal. It writes nothing: the form applies what the owner ticks and saves through its own Save. Same admission, privacy setting and usage log as `/admin/ai/compose` (feature "rewrite"); it answers with the fast model when Settings → AI has one. Listed in `admin_ops.rs` as excluded with its reason (prepare-only, outside the agent's write path).
- `components/admin/editAi/` (`EditWithAi` card, `useEditWithAi` hook, `FieldDiff`) and `lib/admin/editWithAi*.ts`: the instruction field, a word-level diff per field (the editor's `diffWords`) with a tick each, Apply N to the form, Try again, Discard, and after Apply an Undo that restores only the fields still holding what Apply wrote. A field edited since the question is left alone. Used by the series form and by the editor's Document tab (title, summary, tags, meta description, share title, cover alt text; posts, TIL, wiki pages and pages).
- Board `EditorAssist.dc.html` gains "Admin · Edit with AI · every state" (waiting, applied with Undo, nothing to change, a refused field, no key, failed, a list's rows arriving, the phone), drawn before it was built.

## 2026-12-21 — Fix: the due-date route is classified for the assistant
- `PUT /admin/docs/{slug}/due` (added with the Calendar's due dates) is now listed in `admin_ops::PLANNED` as a T1 write, like the social card, so `every_admin_operation_is_a_read_planned_or_excluded_exactly_once` passes again.

## 2026-12-21 — Refresh lane F, part 16: Site notice (board 27, M214; ADR-164)
- Board 27 gains the M214 tile; Settings → Site notice builds it: a slim bar under the header of every public page with a message (200 characters), a tone (info or warning) and an end date after which it leaves by itself. A reader can close it and it returns only when the wording changes. `GET /api/site-notice` (public, only what is showing), `GET/PUT /api/admin/site-notice`, tracked in Settings history, Reset panel.
- "Read-only while a deploy runs": with the switch on and the deploy agent reporting a running deploy, admin changes answer 503 with a plain message; readers, the deploy routes and the notice switch stay open, and an unreachable agent holds nothing.
- Settings history now names writing defaults, search, media and the notice.

## 2026-12-21 — A day's use of the assistant is counted against its quota (plan §66 review 5, ADR-169)
- `infra/agent/quota.rs`: counts an audience's runs and spend over the last 24 hours and its tool calls over the last minute, and says which limit is reached. Only the limits a quota sets are counted. Migration 0094 adds two indexes.
- Both start routes refuse a spent day with a 429 and a plain sentence; `HostAdmission` checks the quota before every model call (a day's limit ends the run, a tool-call rate is waited out for up to 20 s first).
- `Roster.quota` is the tightest quota across the contracts. The host's ceilings for visitors are 500 runs, $3 and 120 tool calls a minute a day (the owner is not limited: the monthly cap is theirs).
- Tests: the pure rule (4), the counts against real Postgres (3), and the roster quotas (1).

## 2026-12-21 — Home and Articles go back to their original layouts (owner), with Insights on Articles
- Home: the third column at 1512 (`HomeRail`) is deleted. The featured row is two columns at every width, and Continue reading, Most read and Series show as the full-width sections they are on a narrower screen. Board 18 carries a note.
- Home, Continue reading: up to three cards (two on a phone) with the post's title, "40% read · 15 min left" or "Part 2 of 5", a bar and Resume/Start, instead of two bare strips.
- Home, Topics: each card shows the topic's description, and every post under it shows its own summary (two lines, one on a phone), as the Discover and Series cards do.
- Articles on a desktop: the page of before #283 is back (head tiles, topics and series rail, filter bar, list/grid/timeline, right-hand panels; default view is the list again). The topics pane, chip row, two-column cards, Filters modal and their three tile specs are deleted. The phone page is unchanged.
- Articles, new Insights panel in the slot the publishing heat map held; the heat map moved below the list. `lib/articleInsights.ts` works out at most three insights from the reader's own history in the browser (unfinished post, next series part, posts newer than the last visit, a topic part way through, a short unread post, or where to start). No model is involved; the owner-side agent insights of AGENT-PLAN §38 are not built yet.

## 2026-12-20 — Child runs and `research.ask` (plan §62 C1; ADR-163)
- A tool can start a helper run: `agent_runtime::child::{slice, follow}`, migration 0093 (`agent_runs.parent_run_id`), a hub of its own for helpers. The helper gets 40% of what the asking run has left; its spend is added to the asking run's usage (`ToolOutput.spent`, wire contract 0.7.0), and stopping the asking run stops the helper.
- The owner's assistant has `research.ask`: it hands a question that needs reading across published posts to a helper with the visitors' read-only tools and gets back only the answer.

## 2026-12-21 — Same post open somewhere else (board 33 M356; ADR-174)
- Saving a post carries the version it was made on (`If-Match`); the server refuses a save on top of another device's with a typed 412 `edited_elsewhere`, so the second save no longer silently wins. New `GET /admin/docs/{slug}/version`; `GET`/`POST /admin/docs` return `version`.
- The editor asks for the version every 30 s and when the tab returns; a newer one shows "Edited on another device 2 min ago." with Compare (their newest version against yours, side by side), Take theirs and Keep mine. Autosave waits for the choice; nothing is overwritten before it.
- Renaming a document's address no longer touches `updated_at` (the save after it does).
- Deviation: the strip's amber is the theme's `--warn`, not the board's fixed `#e8a23a`.

## 2026-12-21 — Cover focal point (board 33 M357; ADR-160)

## 2026-12-21 — Cover focal point (board 33 M357; ADR-161)
- Tap the cover in the editor's Document panel to set the point that matters (arrow keys move it, "Centre the crop" clears it); the 16:9, 1:1, tall and share-image crops preview beside it. Stored as `metadata.coverFocus` (whole percentages), dropped when the cover is replaced or removed.
- The share image's Diagram layout and the editor's cover crop around the point (`object-position`); the share image's `?v=` hash includes it.
- Deviation from the tile: the preview shows the real cover at the panel's width (the board draws gradients), so the left image is the cover's own height and not 168 px; the hint is always "tap to set the point".

## 2026-12-21 — Shell: the browser bar follows the page, and Back closes the top layer (board 33 M340, M341; lane C, ADR-162)
- Browser colour (M340): `<meta name="theme-color">` takes the page background in light and dark, in every theme family and after a change in Settings > Appearance, and the topic accent only on a post's own topic page. The two fixed `viewport.themeColor` values are gone. The iOS status bar style follows light/dark (iOS applies it at launch).
- Back closes the top layer (M341): one history entry per sheet, dialog, lightbox and ⌘K (`lib/layerHistory.ts`, `hooks/useLayer.ts`). On a phone Back closes the Contents sheet, the reading panels, the Filters sheet, the assistant sheet, the Graph drawer and bottom sheet, the confirm dialog, the `?` sheet, the image viewer, the editor's dialogs, floating panels and phone sheet; the ✕, Esc and the scrim pop the same entry. The palette waits for its entry to pop before it navigates, so Back from the page it opened returns to the page it was on.
- Deviation: the two tiles are behaviour diagrams (nothing to measure on a page), so they have no `parity:tiles` spec; both are checked in a phone-sized browser run and in Vitest (`browserColor.test.ts`, `layerHistory.test.ts`).

## 2026-12-21 — Calendar extras, part 1: goal, plan, due dates, ideas, year (board 32; ADR-171)
- The Calendar's first tile now measures the month against the writing goal: one segment per post (live, scheduled, still to plan), a tick for how far the month is, pace in words and a twelve-month strip (M320). Tiles read "Drafts due" like the board.
- Plan the month (M322): the draft due soonest (else the latest touched) goes to the next open best slot, one tap, with Undo. A rule, not a model.
- Draft due dates (M321): `PUT /api/admin/docs/{slug}/due` stores `metadata.due`; the day card sets, changes and clears it, and due drafts show on their day. `DateTimeField` gained `dateOnly`.
- Ideas with a target date show on their day (dashed), can be dragged to another day and started as a draft from the card (M325); stretches without a post longer than the usual gap carry a quiet marker (M326).
- Topic chips and a mix bar fade other topics (M324); a year strip by the title and a Year view of twelve mini months (M323).
- The grid is a roving-focus grid: arrows, PgUp/PgDn, `.` today, M W Y L views, I new idea; the keys are in the site's `?` sheet (M332). Every move or schedule offers Undo (M328, first part).
- The Calendar is full width, as the owner asked, in `folio.css` and the app. Fixed: the ideas lane was drawn on top of the day card (both absolutely positioned), so the day card was never visible.

## 2026-12-21 — Select anything, part 2: Suggest (three versions) and Ask about this (lane A, AGENT-PLAN §64 S2, S3)
- Tooltip: **Suggest** shows three versions of the selection side by side (A, B, C with their length change) from one model call; Use writes the chosen one as one undo step, Mix… builds a text from sentences of any version, Tweak asks again for all three. A version with a broken `:::` block is dropped; the card says so when fewer than two are left.
- Tooltip: **Ask about this** takes a question about the selection to the docked assistant without changing anything: the quote shows in the panel with a "¶ 4 · 1 sentence" chip, goes with every question until dropped, and under the answer "Suggest a fix as a diff" (W1 block diffs for the text, found again by its words even if it moved) and "Find a source" appear.
- The composer's accept logic moved to `applyAnswer` so Suggest and the composer write the same way.
- `lib/editor/suggest.ts` (parse, mix), `lib/agent/attached.ts` (the attached selection), `locateQuote` in `rewriteTargets.ts`.

## 2026-12-21 — Select anything, part 1: every tooltip edit is a block diff, ⌘I opens the bar (lane A, AGENT-PLAN §64 S1, S9)
- The tooltip's Ask (free-form change) now shows a word-level diff per block with Accept, Reject and Tweak instead of the composer card, like Rewrite, Shorten, Expand and Fix tone; every one of them can be tweaked. An answer that is a list or a block (not text for the paragraph) falls back to the composer card; before, only its first paragraph was kept, so Accept dropped words.
- A suggestion whose answer carries a broken `:::` block (the renderer's linter) is no longer shown.
- The four rewrites are entries in `lib/editor/tools.ts` (`REWRITES`), read by the strip, the tooltip, the phone sheet and the tweak; the AI tab's three chat chips are `CHAT_PROMPTS` there. Deleted the strip's own list, `REWRITE_INSTRUCTIONS` and `inlineFrom`.
- ⌘I over a selection moves the focus into the tooltip, Tab and Shift+Tab go round its actions, Esc closes it and keeps the selection. Italic stays on the strip's button and on `*text*`. Listed in ⌘/.
- Board `EditorAssist.dc.html` gains "Editor · select anything, states and places" (Suggest working, Mix and failed, image alt text proposal, the code project bubble and its result, Fix this error, the Markdown view, Ask about this in the panel, the proactive chip and its Settings panel, the phone sheet): the states the first section did not draw.

## 2026-12-21 — Reader: code never wraps, and the next-part bar steps aside while reading
- Code lines no longer wrap anywhere: a long line scrolls sideways inside its block (the owner: no fitting, no option to fit). The "Wrap" button in every code block's header, the reader's `codeWrap` preference, the Settings → Reading "Wrap code lines" row and the site default `code_wrap` (a field of the `site_reading` settings blob, so no migration; an old blob's extra key is ignored) are removed, with the phone's wrapped-by-default rule. The block's rows are one grid column as wide as the longest line, so a highlighted or added line's band reaches the end when scrolled. An author's own per-block "Wrap long lines" in the editor stays.
- The phone's "Next · Part n of N" bar (`.pbar`) floated over the text and sat on callouts and headings. It now leaves the way the header does once you scroll down (`html[data-chrome="away"]`) and returns on the way up.

## 2026-12-21 — Refresh plan: review notes for M340–M358
- `REFRESH-PLAN.md` gains the corrections found when the owner asked for every new item to be checked: the browser colour follows the site's own light/dark switch, Back closes only modal layers on touch, pull to refresh needs a visible Refresh button, container queries go on the wrapper, the date picker never guesses, the health board has severities, "Stay signed in" needs a renew endpoint, and a stale save is a 409 on the server. No code changes.

## 2026-12-21 — Reader lane, board 33 part 1: no one-word last lines and cards that fit their container (M349, M350; ADR-161)
- M349: one global line-breaking rule in `_base.scss` (`:where` so it has no specificity): `text-wrap: balance` on headings and title classes, `pretty` on paragraphs, lists, captions and summaries. The page-by-page `balance` and `pretty` declarations (14 of them, in `_home`, `_writing`, `_kit`, `_reading-kit`, `_post`, `_graph`, `_note-stack`, `_components`) are deleted; `lib/textWrap.test.ts` fails if one comes back (only `_base.scss` and the editor's own title field may set it).
- M350: the Home Latest post card, the Most read card, the series card and the Articles card sit in a `.k-cell` (the size container, on the wrapper and never on the card, as the plan's note says) and change with `@container card`: narrow under 400px (no cover, one compact block; the old phone layout), mid (cover on top), wide from 640px (cover beside the text, new, as the board's "wide" tile). Series cards stack their progress line under 340px; the Articles card drops its 64px cover under 320px.
- The three grids that fed those cards (`.k-g3` in Latest, the Most read and Series lists, `.wri-cards`) now use `.feat-grid` (auto-fit columns by room), so the media queries that set their column counts are deleted along with the phone overrides of `.k-pc` and `.hm-mr`. `lib/containerCards.test.ts` fails if a width media query restyles those cards again.
- Deviation: the stat tiles (`.ly-tl`) are not converted; their row is content-sized and cannot be a size container without collapsing, so the ≤900px full-width rule stays. At 820px the Latest cards are two compact cards per row (cells are 378px, under the 400px cover tier).

## 2026-12-20 — Editor tools: the registry carries skill, output, checks and cost, and the assistant runs it (lane F, ADR-157)
- Every entry of `lib/editor/tools.ts` now says which skill it is (name and version), what it gives back (a diff, an insert, a note or a panel), the checks its answer passes (a closed list) and what it costs (local, cheap or model). The Tools tab shows the cost instead of "cheap" on every row.
- The strip's four buttons (Rewrite, Shorten, Expand, Fix tone) are registry tools; the list in `FormatStrip.tsx` and the instruction table in `aiTasks.ts` are deleted. The paragraph tool called Expand is now "Expand the paragraph" so the two do not share a name.
- `backend/src/infra/agent/domains/editor/tools.json` is the registry as data and a Vitest test fails when it differs (`UPDATE_TOOLS_JSON=1 npx vitest run lib/editor/tools.test.ts` writes it). New assistant tool `editor.run_tool` (pack `editor_pack.rs`, contract `domains/editor`, tier T1, a read): it runs a tool on a passage through the compose route (same budget gate and renderer check) and answers with the exact `quote` and `replacement`, which the assistant then proposes with `docs.replace_text`. Why: the assistant could reach none of the editor's tools, and a second list would drift.

## 2026-12-21 — Explore round 2: Graph panel and Path, Discover views that are never empty, resizable ⌘K, smooth nav scroll, three-item dock
- Board 37 (M409 to M416) added to `docs/redesign` and `REFRESH.md`.
- Graph's left panel, Discover's rail and a Path's stops share one card (`explore/PageRow`). Path mode is rebuilt: two stops and a swap, a summary, a numbered route with the way each page is reached; a long result wraps inside the left column and no longer runs under the canvas.
- Discover's Reading path, Map and Surprise me are built from topics and shared tags when nothing is embedded (`lib/discoverFallback.ts`), so none shows an empty state; the map has a legend with counts and a caption that says how it was placed. Phone map shows one label.
- Graph fit keeps the edge nodes' labels inside the phone canvas.
- ⌘K can be resized by its edges and bottom corners (Alt+arrows from the keyboard, Alt+0 or a double-click to reset); the size is remembered (`lib/search/paletteSize.ts`, `hooks/usePaletteResize.ts`).
- The header and the phone dock hide on scroll down and return on scroll up on every page, on `transform` only, ignoring iOS's rubber-band and always shown at the ends of the page; `will-change` only while they move.
- Phone dock: Articles, Series and Wiki; Graph is a tab of Wiki and Discover a tab of Articles (option C on board 37, until the owner picks).
- Removed the dead `.gr-fromto`, `.gr-pick*` styles and the old Discover rail card markup.

## 2026-12-20 — Fix Home on a phone: small cover captions and the holes around the ticker
- Ranked rows 02 and 03 print their cover's code caption ("in<&mut self>", "SELECT … FOR UPDATE") over a 56px drawing; board 1 draws none, so the caption is hidden on the small cover.
- The ticker had 80px above it and the page padded 64px below it before the footer, about 80px of nothing on each side on a phone; now 28px above and 20px below (Home only).

## 2026-12-20 — Review detectors for loose gaps and empty bands
- `frontend/parity/review` gains `loose-gap` (a row far further from its neighbour than the rest are from each other) and `empty-band` (a box with a lot of empty floor under its content), with fixtures and two self-test cases (26 pass). Both are warnings, since a hero or a dialog can be airy on purpose. The owner pointed out components with big gaps between rows; this finds them in the built app and on the boards. Run on boards 12, 30 and 33 it raises a handful of findings, all of them real empty areas.

## 2026-12-20 — Refresh board 33: more components and states (M340–M358)
- New board `Refresh33-More-components.dc.html` draws nineteen ideas the owner approved ("Ya"): browser colour that follows the page, Back closing the top sheet, phone landscape and the tablet tier, pull to refresh on live lists, reading fonts, one selection menu, Cite and copy as Markdown, balanced titles, container-query cards, the right keyboard per field, a Graph list view, a finished date picker, a site health board, a session that never eats a draft, a banner when a post is open elsewhere, a cover focal point and instant actions with a soft undo. Added to `REFRESH-PLAN.md` (R41) and the build map in `REFRESH.md`; no product code changes. Checked against master first: read aloud, saved posts, Surprise me, the pinch lightbox and read ahead already exist and are left out.

## 2026-12-20 — Model router and a fast model (plan §62 A5; ADR-157)
- An agent's `route` now chooses its model. `agent_runtime::router` holds the host's models by route name and a `Chain` that asks the next model when one is unavailable (before anything was streamed; never for a refusal or a request that is too long).
- Settings > AI: **Fast model**, a smaller model of the same provider for visitors' questions, with the main model behind it. Empty means the main model does everything.

## 2026-12-20 — Refresh lane F, part 15: what counts as a read, and live view on or off (board 27, M215; ADR-156)
- Settings → Analytics: a read is a view that got halfway, three quarters or to the end, and stayed any time, 10, 30 or 60 seconds. The "Read to end" figures (the Readers tile and its sparkline, Top content, the Library column, the post panel, the AI brief) count with this rule, and are titled "Finished reading" whenever it is not the whole page. The rule is read inside the SQL (`site_settings.analytics_rules`), so no screen can disagree. The depth funnel keeps its fixed quarters.
- Live view switch: off, the Readers view opens no socket and the panel says so.

## 2026-12-20 — Run events and the owner's tray (plan §62 C4; ADR-153)
- Migration 0092: `domain_events` (an append-only outbox of facts) and `event_cursors` (where each reader stopped). `infra/events.rs` appends in the caller's transaction and hands events to each `Consumer` in order, at least once; a daily job trims events every consumer has read after 30 days.
- The run index now appends `agent.run_started`, `agent.run_needs_owner`, `agent.run_finished` and `agent.run_failed`. `RunNotices`, the first consumer, puts "The assistant is waiting for your yes" and "The assistant couldn't finish a run" in the notification tray (owner runs only, one unread waiting item at a time), routed by Settings > Notifications > jobs.

## 2026-12-20 — References: Find in draft also finds quoted paper titles and "according to X" (R1, lane B)
- "Find in draft" now proposes a quoted title that reads like a paper ("the paper “Hazard Pointers: Safe Memory Reclamation” (Michael, 2004)": capitalised words, no sentence inside, and a cue before or after it) and a source named with "according to Michael and Scott". Both are looked up by title (`source: "title"` on `POST /admin/references/lookup`, an exact title match in OpenAlex, never a near miss) and dropped when the post already lists that work under another spelling or address. A name nothing matches is offered as a row that still needs its address. Each found item now says which ¶ of the draft it is in. Table tests per pattern in `lib/referenceDetect.test.ts`.

## 2026-12-21 — The working strip on an item's card: one bar, no ring (lane E)
- The strip drew a progress ring with "2/5" inside and a line along the bottom, and said "2 of 5" a third time. It is now two rows: the assistant's mark, what it is doing (two lines) and Stop, then one rounded bar with the count on its right. A job that counts nothing shows its step count and no bar, so no progress is made up. Paused shows the still mark.

## 2026-12-20 — Assistant tools: reply to a reviewer, mark notifications read, move a scheduled post (plan §60; ADR-169)
- `reviews.reply` (T3): the assistant proposes a reply under a reviewer's comment; the Allow card shows the words, the reviewer reads it on their link. The link's secret and the reviewer's words never reach the model. Undo withdraws the reply (new owner-only `DELETE /admin/review-comments/{id}`, which refuses a reviewer's comment); Redo posts it again, and is refused with a reason once the link is closed.
- `notifications.mark_read` (T2): marks the newest 50 unread notifications (or named ids) read and journals exactly which; Undo puts those back to unread (new owner-only `POST /admin/notifications/unread`), so a notification the owner had already read stays read.
- `calendar.move_post` (T2): moves an already scheduled post to another slot; scheduling, publishing and unscheduling stay `docs.set_status` (T3). Undo puts the old time back unless the post was changed since.
- The per-day limit in Settings → AI (now "Preference changes per day") counts every T2 tool, not only settings and dictionary words: saved views, comment resolving, calendar moves and notification changes too. A test fails when a T2 tool is not counted.

## 2026-12-20 — Refresh lane F, part 14: Media settings (board 27, M212; ADR-154)
- Settings → Media: widest original kept (1600 / 2400 / 3200 / as uploaded), quality of the WebP and AVIF copies, remove location data from JPEGs, and require alt text (the editor's missing-alt check becomes an error). Applies to new uploads. `GET/PUT /api/admin/media-settings`, tracked in Settings history, Reset panel. The media library records the stored size.

## 2026-12-20 — Refresh lane F, part 13: Search settings (board 27, M210; ADR-151)
- Settings → Search: switch Posts, Wiki or TIL out of reader search and ⌘K, add synonyms ("pg" also finds "postgres"), and pin a published page to the top for an exact query. `GET/PUT /api/admin/search-settings`, tracked in Settings history, Reset panel. Pages are always searched.

## 2026-12-20 — Calendar extras board 32 (M320–M339)
- New board `Refresh32-Calendar-extras.dc.html` draws twenty Calendar ideas on top of the existing Calendar board: goal meter, week with hours, year view, ideas on the grid, quiet gaps, quick add, drag feedback with Undo, topic filter, newsletter days, a private calendar feed, keyboard navigation, hover preview, checks, list search, phone agenda, empty month, spread a series and push later posts back. Listed in `REFRESH-PLAN.md` (owner R40), `REFRESH.md` and `README.md`; `dc-files.js` rebuilt. No app code yet: each tile waits for keep, change or drop, except M320 and M322 which the Calendar board already draws.

## 2026-12-20 — Leftover screens onto the shared parts, motion test and duration ratchet (M225, M226, M173, M174; ADR-152)
- Thirteen places (Guestbook, Glossary, TIL, Newsletter archive, Changelog, Status, Discover and its four views, Graph, ⌘K), the Highlights panel and the code project's file area now render `EmptyState`; Comments shows skeleton bars while loading and an `EmptyState` when there are none (M249). Deleted `cp-empty`, `hl-empty` and `cm-empty` styling.
- Header, reader bar, theme picker and the bell render `IconButton`; each gets the site tooltip and name from one `label`.
- Home series cards use `StatusLabel` (Ongoing, Complete) in the board 3 size. Deleted the retired `.rd` pill on covers and the dead `.ct-row`/`.ct-red` (`npm run parity:legacy` is clean again).
- Fixed: a second, older `.k-stag` rule won over the tokenised one, so staggered lists took 450 ms, had no eight-item limit and ignored Slow motion. `--stagger` is now a token and `.rail-row` uses it.
- New `npm run motion` (M173): 60 and 120 Hz on a virtual clock, Slow motion ×5 and Reduce motion, in CI's parity job.
- New `scripts/check-motion-durations.py`: CI fails an added raw duration in SCSS (M174).

## 2026-12-20 — Refresh lane F, part 12: Writing defaults (board 27, M213; ADR-150)
- Settings → Writing defaults: the topic a new post starts in, a Markdown template for its body, and how long after the last keystroke an existing draft saves (2.5 / 5 / 10 s). Smart quotes and spellcheck language are listed as planned. `GET/PUT /api/admin/writing-defaults`, tracked in Settings history, with a Reset panel.
- A multi-line settings field (`.set-area`) was drawn 30px tall because `.set-f .k-inp` out-ranked it; it now grows by its rows, on touch too.

## 2026-12-20 — Refresh lane F, part 11: Settings history with Undo (board 27, M218; ADR-149)
- Settings → Settings history lists the recent changes to the owner's settings (which setting, what changed as `field: old → new`, when, who) and offers Undo on the newest change to each. Migration 0091 `settings_history`; the settings repository writes the row in the save's transaction; `GET /api/admin/settings/history`, `POST /api/admin/settings/history/{id}/undo`. Credentials are never tracked.

## 2026-12-20 — Refresh lane F, part 10: export everything, reset a section (board 27, M217; ADR-146)
- Settings → Backup: "Download everything" gives one zip of the same files the GitHub backup copies (posts and wiki as Markdown, the rest as JSON, images listed), without needing a repository. `GET /api/admin/backup/download`.
- Reading and motion, Home, Feeds and Notifications end with a Reset panel: "Reset to defaults" behind a confirm puts the whole page back to what the site shipped with. `POST /api/admin/settings/reset {section}`.

## 2026-12-20 — Refresh lane F, part 9: Feeds settings (board 27, M211; ADR-145)
- Settings → Feeds: each item shows the summary or the full text, 20 / 50 / 100 / all newest items per feed, and a switch for the topic and series feeds. Full text goes out as `content:encoded` (RSS), `content` (Atom) and `content_html` (JSON Feed) with absolute links and images; off, `/topics/*` and `/series/*` answer 404 and the Feeds page, topic follow buttons and feed `<link>` tags leave them out. `site_settings.feed_settings`, public `GET /api/feed-settings`, JWT `PUT /api/admin/feed-settings`.

## 2026-12-20 — Reader: stacked notes on desktop (board 29, M262)
- On a desktop window (1100px and up, mouse), clicking a link to a post or wiki page in the article, in a pane or in "Linked here" opens it as a pane beside the page you are reading; the page becomes the first pane. The newest pane takes the room, the one before it is a reading column, older ones fold to a spine that brings them back when clicked. Each pane has "Open as page ↗" and a close button; Esc closes the newest; a ⌘/Ctrl/Shift click, a phone and a narrow window navigate as before. The stack is in the URL (`?n=/writing/…`) so back, reload and a shared link restore it, and closing it returns to the scroll position you left (`lib/noteStack.ts`, `components/post/NoteStack.tsx`, `styles/_note-stack.scss`; ADR 143).

## 2026-12-20 — Refresh lane F, part 8: leave out my own visits (board 27, M215; ADR-142)
- Settings → Analytics and comments gains "Leave out my own visits": while a browser is signed in as the owner it sends no page-view beacon. Stored as `site_settings.analytics_rules`, public `GET /api/analytics-rules`, JWT `PUT /api/admin/analytics-rules`; the page now saves comments and this rule through one Save bar.

## 2026-12-20 — Reader: code names across a series (board 29, M263)
- In a later part of a series, resting on a function or type name in a code block (a tap on a phone) shows a card "Defined in part N · title", the first lines of the definition and "Open part N →". The earlier parts are fetched the first time a name is looked up; the definition is found by keyword in the code text (`lib/symbols.ts`, tested), the nearest earlier part winning. A name no earlier part defines shows nothing, and Esc or moving away closes it (`components/post/SymbolPeeks.tsx`, one `.hc` card like links and glossary; ADR 144).

## 2026-12-20 — Editor: History names and the assistant's marks, the paragraph readers re-read, Review in phone Details (board 30 M308, board 21)
- A version can be named (migration 0089, additive; `PUT /admin/docs/{slug}/revisions/{id}/name`, 60 characters). A named version is kept past the pruning of old autosaves. History shows it in bold with a "named" label; the version number and time move to its tooltip. Every row is one line now, as the board draws it: "You · 2 h" with the change in words from the version before, "✦ Assistant · v9" with the time, "Now" with unsaved or saved.
- Versions say who made them: the assistant's own saves (the docs pack sets `author: "assistant"` on the save route) are marked ✦. A save from the editor is always the author's, an accepted rewrite included, because the author pressed Accept.
- The History scrubber: a custom slider with one stop per version, oldest to "Now". It stays at the top while the list scrolls, drags and takes arrow keys, Home and End, and shows the changes of the version it rests on right under it (only that version is fetched once the pointer stops).
- Phone Details, Review group: the draft's review links as "N readers asked", the comments left and how many are not yet resolved, and Open comments (to Author tools for this document). Readers group: "Most re-read ¶ 5 Virtual nodes".
- Most re-read: when a reader's view closes, the browser reports the paragraph it came back to most and the heading it sits under (`reread_para`, `reread_section` on `page_views`; `lib/rereads.ts`). The post's performance returns `most_reread` only once 3 or more views went back to the same paragraph. ADR-143.
- The Document tab's jump link for the summary says "Summary", the field's own name.
- The scrubber's track starts and ends a knob's radius in, so the knob stays inside the panel at either end.

## 2026-12-20 — Editor side panels, part 2: Outline drag, Explorer cards, grouped Find, the AI proposal card, views change sides (board 30, M306, M307, M309, M315, M317)
- Outline (M306): a heading row has a grip; dragging a heading (grip with a mouse, a 350 ms press on touch) moves its whole section, a drop line shows where, "↕ +N blocks" travels with it, Esc cancels. ⌥↑ / ⌥↓ move the section from the keyboard and a live line says where it went. A heading whose section has a rewrite waiting wears the ✦ ring. Non-heading blocks stay listed, indented, so nothing in the old outline is lost. Section maths is in `lib/editor/outline.ts` (`sectionAt`, `dropSlots`, `moveSection`, tested).
- Explorer (M307): Pinned and Recent cards above the tree (a pin button on each row's hover, five recents, both kept per browser), the Draft / Scheduled / Live `StatusLabel`, the hover tip "N min read · edited X ago", and a row dragged onto the page inserts a link. Known difference: board 30 draws Draft in the accent colour and Scheduled in violet; the shared `StatusLabel` (the board's own "like everywhere else", M111) draws Draft quiet and Scheduled accent, and the shared component wins.
- Find (M309): "N in M sections" in the field, results grouped under the section they sit in, the old text struck and the new green once a replacement is typed, a sticky `Replace all N` and "Replace this one" (`lib/editor/find.ts` `groupBySection`).
- ✦ AI tab (M317): rewrites waiting in the draft show first as one proposal card, "✦ 2 waiting · 1 of 2", the old text struck, the new bold, Apply / Edit / Next →; with one waiting, Next gives way to Dismiss. Edit selects the range in the page. It reads the rewrites the page already holds, so nothing new is asked of the assistant (`PendingProposals.tsx`). Lane E's M278 / M279 card on the Agent board stays theirs.
- Views change sides (M315): Outline, Checks and ✦ AI can be dragged to the other panel, where a dashed "drop here" zone shows at the canvas edge; ⌥⇧← / ⌥⇧→ does the same from the keyboard and a toast says where the view went. A moved view keeps its tab, count, badge and key (⌘⌥N follows the tab order), and "open Checks" from the status bar or a check card opens whichever side it is on now. The choice is stored with the layout (`moved` in `lib/editor/layout.ts`; `leftViews` / `rightViews` give each side's tabs). The stored layout is now only written after it was read once: a strict-mode remount had overwritten it with the default.
- Not built: M308 (History named versions, ✦ assistant marks, the scrubber) needs the backend to keep a name and an author per revision; it waits for that.
- Moved out of `LeftPanels.tsx`: `ExplorerPanel`, `FindPanel`, `OutlinePanel`, `panelTree`. The Find typeahead exemption moved with it.

## 2026-12-20 — Board 28: Ask this series and Make me a path (M287, lane E, ADR-148)
- Backend: `POST /agent/guest/ask` takes a `series` slug (instead of `slug`) and the task `path`. A series is read from its published parts in order, each under a heading with its address, sharing 24,000 characters equally so the last part is not the one cut off; a part the owner retired is left out. A path is made from the list of every published post (title, address, topic, minutes, a 160-character summary; at most 150), so it needs no tool call. A request names one scope, and a task that does not fit it (a summary of a series, a path about one post) is refused before anything is spent. Same switch, allowance and burst guard as before.
- Frontend: `AskCard` is the one card (`AskPostCard`, `AskSeriesCard` and `MakePathCard` are thin); `answerParts` now turns `[Title](/writing/slug)` into a link, only for an address under `/writing/`, so an answer cannot link outside the site. "Ask this series" ends a series page; "Make me a path · Discover" is a dashed card under Discover's question box that opens into one line.
- Tests: scope choice, series sharing, catalogue cap, link whitelist.

## 2026-12-20 — Board 28: live cards pinned to the admin home (M283, lane E, ADR-147)
- Migration 0090 `pinned_cards` (one row per kind, last count and when). `domain::PinKind` is the closed catalogue: broken links (hourly), drafts idle 14 d (daily), readers this week with its trend (live), confirmed subscribers (live). `Refresh::is_due` says when a stored count is old enough.
- `api/pins.rs`: `GET /admin/pins` (cards, plus the ones not pinned), `POST /admin/pins`, `DELETE /admin/pins/{id}`, `POST /admin/pins/{id}/run`; a worker (`spawn_pinned_cards_worker`, every minute) counts the cards that are due. A live card is counted when asked and stores nothing. `health::build_report` is now shared with the content-health route so the broken-link count is the one Author tools shows.
- `PinnedCards` in the Library aside: the number, "ran 2 h ago" with a ↻ that counts again, ✕ to unpin, "+ Pin an answer" to choose from what is left. The assistant can read the cards (`pins.list`). Tile spec M283 passes in both themes.
- Also classified the revision-name route for the assistant (it was the one admin route with no decision, which failed `every_admin_operation_is_a_read_planned_or_excluded_exactly_once` on master).

## 2026-12-20 — Board 28: ghost cards at the end of a list (M284, lane E, ADR-144)
- `GET /admin/suggestions`: up to three ideas read from the questions readers asked in Discover (30 days, at least two askers, not already an open idea, topic of the page that answered), and the most-read post Home does not feature while the row has room. `domain::idea_suggestions` holds the rules; `discover::most_asked_questions` the query. Nothing is written by a model, so it costs nothing to show.
- `GhostCard` (`components/ai`): the dashed card, a button. Tapping it on the Ideas lane saves the idea and the next one appears; on Settings > Featured it adds the post to the list being edited (the settings bar saves it).
- The assistant can read the same list (`ideas.suggested`).
- Tile spec M284 passes in both themes. Not built: a "next series part" ghost (planned parts already draw as rows of the series).

## 2026-12-20 — Board 28: the assistant on an item's own card (M277, M281, M282, lane E, ADR-141)
- Backend: the hub's `LiveRun` carries the last tool call, so `jobs::target_of` can name the item a running job is about (docs → `document` slug, series → `series` slug, ideas → `idea` id); `GET /admin/agent/jobs` rows gain `target`. `journal::recently_edited` and `GET /admin/agent/edited` list items the assistant changed in the last 14 days with the changes that still stand (an undo cancels its change, a redo brings it back).
- Frontend: `ItemAssist` (`components/admin/assistant`) draws the working strip with Stop, the "edited 2 h ago · 3 changes" badge that opens the old and new words with Undo, and a ✦ corner that asks one line about the item. It is on the Library table, board, phone rows, series header and the ideas lane, and nowhere while the assistant is off. `lib/agent/edited.ts` and `editedStore.ts` (polls every 30 s while a badge is on screen) feed it.
- Tests: target mapping, the edited list through undo and redo, and `workOn` and `editedLine`.

## 2026-12-20 — Board 28: "Ask this post" card at the end of a post (M287, lane E)
- `components/companion/AskPostCard.tsx`: a one-line question, two starters and the answer growing in the card, on the reading companion's engine (`/agent/guest/ask`), so its switch, allowance and section citations apply. Not drawn when the companion is off. Enter sends; a phone also shows an Ask button. Wired into `PostPage` at the end of a post (one line).
- `AnswerView` moved out of `CompanionPanel` into its own file so the panel and the card share it.
- Tile spec M287. Not built: "Ask this series" and Discover's "Make me a path" (the guests' helper answers about one post).

## 2026-12-20 — Board 28: review deck, flip for why and the hand-off card (lane E, ADR-136)
- Review deck (M279): the Inbox offers "Review one by one" when two or more changes wait. A stack with the count on top; swipe right applies, left dismisses, up looks again later, or use the arrow keys or the three buttons. A card leaves only once the answer was sent. `components/ai/ReviewDeck.tsx`, logic and tests in `lib/agent/deck.ts`.
- Flip for why (M280): "Why?" turns the card to the call's tool, arguments and age, with "Open the run →" into the panel.
- Hand-off card (M288): the jobs tray's "Hand off" shows the job's progress with a link, a scannable code, "Open on desktop/phone" (share sheet, else copies the link) and "Copy link". A link `/admin?agent=<conversation>` opens that conversation's panel on the device that follows it, then drops the parameter. `lib/qr.ts` draws the code (checked against OpenCV for every link length 1 to 213), `components/ui/QrCode.tsx`.
- Tile specs M279, M280, M288. Known differences: the board's deck card is a short animation without before and after or "Why?"; the board's flip front is an Analytics insight; the board's code is 34px and says "on 2 devices".

## 2026-12-20 — Refresh board 31: the areas that were never drawn (M246–M258)
- `docs/redesign/Refresh31-Unboarded-areas.dc.html`: one tile per item (comment replies, Markdown with Preview, awaiting approval, loading and empty, reply emails, TIL chips and search, guestbook replies, welcome email, 404, error page, sign-in on phone, status page, Deploy/Backup/Security). `refresh.css` gains the `mx31-*` classes; `REFRESH.md` and `REFRESH-PLAN.md` list it. Nothing is built from it until the owner answers keep, change or drop.

## 2026-12-20 — Refresh lane F, part 7: Settings → Home builder (board 29, M289)
- Settings → Home: reorder Home's sections by drag or the handle's arrow keys, hide any but the hero, pick Latest's card style (Cover or List), with Home drawn as blocks beside the list. The hero stays first and shown (ADR-140).
- Home renders the sections in the owner's order; a reader's own list or grid choice still wins over the owner's default for Latest.
- Backend: `domain::HomeLayout` (each section once, style only on Latest, hero pinned), public `GET /api/home-layout`, JWT `PUT /api/admin/home-layout`. No migration.

## 2026-12-20 — Refresh lane F, part 6: Notifications, Your account and reader shortcuts (board 27, M207, M208, M216)
- Settings → Notifications: five events (new comment, job needs you, deploy failed, new subscriber, error spike) each to Tray, Email or Off, and the address email goes to. Routing is applied once in `insert_notification` (Off stores nothing, Email also queues an `owner.alert` outbox mail); a confirmed subscriber now raises `new_subscriber`. Saving Email with no address is refused (ADR-139).
- Settings → Your account: the passphrase form moved here from Profile and SEO, plus "Sign out everywhere" (asks for the passphrase again, ends every session, keeps this browser signed in). Tokens carry `iat`; the cutoff survives restarts. Passkeys show as planned.
- Settings → Reading and motion: a switch for single-key shortcuts for readers who are not signed in.
- Backend: `domain::OwnerAlerts`, generic `api::site_blob` (key, default, validate) now serving the reading and alert blobs.

## 2026-12-20 — Refresh lane F, part 5: Reading and motion settings (board 27, M205, M206)
- Settings → Reading and motion (new rail section): text size S/M/L, line spacing, footnote placement, code wrap and code line numbers as the defaults for readers who never opened Aa, and the site's motion level (Full, Calm at half the duration, Off for everyone) with a switch for the finished-reading moment and for cover loops. Built on `SettingField` and the save bar.
- Backend: `domain::SiteReading` (closed enums, no free text), `site_settings.site_reading`, public `GET /api/reading-defaults`, JWT `PUT /api/admin/reading-defaults` (ADR-135). No migration: the key/JSONB table already holds it.
- Readers: the boot script sets `window.__siteReading` and the motion attributes before first paint; a reader's own stored choice still wins field by field. `claimMoment` refuses a moment the owner switched off, and `applyMotion` keeps the owner's Off when a reader changes their own switch.

## 2026-12-20 — Fix the /writing layout shift on a phone
- The phone list now sets pixel line heights on its mono and heading text (month header, row meta line, "showing" line, big counts, "Your reading" heading). Rows used `line-height: normal`, so when the web fonts replaced the fallback each row changed height by 1 px and the rows below moved up and back (CLS 0.0141 for a reader with history, 0.0066 without; now 0.0021 in both). The 0.09 in the page-speed note came from the heat map panel, which the phone layout no longer shows.

## 2026-12-20 — Editor side panels, part 1: one header, a rail, floating panels, the Document tab (board 30, M310–M314, M316, M318)
- Both side panels share one 40px header (`PanelHeader`): the left one is its title and «, the right one is Block / Document / Checks / ✦ AI / Tools and ». Counts sit on the tabs: Checks (open checks) and ✦ AI (proposals waiting). The tab row no longer paints AI and Tools in violet (M310).
- Under 300px the five tabs become the glyphs ▢ ▤ ✓ ✦ ⚒ (a container query on the panel); the tooltip carries the name and its key, the counts stay. ⌘⌥1 to ⌘⌥5 open the tabs, listed in ⌘/ (M311).
- A closed right panel leaves a 36px rail of the same five icons with their counts; a click opens that tab (M313). Zen hides the rail on a wide screen.
- The right panel keeps a width per tab and snaps to 260, 320 or 420 while it is dragged; arrow keys step between them, double-click restores the tab's own default (Block 260, Document 320, Checks 320, AI 420, Tools 320). Old stored widths are ignored (M314, `lib/editor/panelWidths.ts`).
- Up to 1200px (was 900) the panels float over the page instead of pushing it; the page dims behind them and a press on it closes them, and the rail stays as the handle. A wider panel pushes as before (M316, `closePanels` in the layout reducer, `useFloatingPanels`).
- Document tab opens with "Ready to publish · N missing" and jump links that open the section and focus the field (`lib/editor/readiness.ts`), then a search over its sections that shows the matching ones, open (M312). Cover alt text now counts as missing once a cover is set, and "alt missing" shows beside Tags and cover.
- Panel states (M318): Outline says "No headings yet", History shows bars while loading, "History didn't load" with Try again on a failed fetch (it used to show an empty list), and "That version didn't load" for a version; Checks says "checking…" until the first render settles.
- Fix: the editor's `.ed-ws button` reset out-ranked the kit, so every `.k-btn`, `.k-chip` and `.k-seg` button lost its border and padding (Duplicate, Preview, Schedule, Upload and the AI chips were bare text). The earlier `:where(button)` fix (#269) still tied with the kit on specificity and won on stylesheet order, which differed in dev; the reset is now `:where(.ed-ws) button`, below every class, so the kit's buttons are the Editor board's again.
- Panel bodies use the board's 10px 12px padding (was 16px).
- Known differences from board 30: the jump link says "Description" as the board does, the field is labelled Summary; the left panel is 272px wide, as the Editor board has it (board 30's schematic editor draws 250px); the empty states are the shared `EmptyState` (centred), not left-aligned sketches. Part 2 (Outline drag, Explorer, Find, History names, AI cards) follows.

## 2026-12-20 — Pause and Resume for agent runs (lane E, ADR-132, wire contract 0.6.0)
- `agent-core`: `RunState::Paused`, `Event::Pause`/`Resume`, `Effect::Hold`/`Release`. Pause takes hold at the next boundary: work in flight finishes and is taken, nothing new starts until Resume, and the held effects are released in order. Cancel, a budget refusal or an ended run closes the pause. Paused time is left out of the wall-clock limit (`Run::elapsed`). 8 state-machine tests including a property-test invariant (`held` and `paused_at` exist only while Paused).
- `agent-runtime`: `Inbound::Pause`/`Resume`; a Pause that arrives behind an in-flight model answer is applied before it; a paused run never times out. `Hub` frames carry Hold/Release and `LiveRun.paused`. Tests with a slow model: no tool starts while paused, then the run carries on.
- API: `POST /api/admin/agent/runs/{id}/pause` and `/resume`; the jobs snapshot has `paused` on a running job.
- Frontend: the jobs tray shows Pause (Resume when paused) and Stop as board 16 draws them; the progress line and run card say "paused". `Frame::Finished` boxes its run (clippy `large_enum_variant`).

## 2026-12-20 — Refresh lane F, part 4: Settings shared parts (board 27, M219–M225, M232) and every page moved onto them
- `SettingField` (M219): label with changed dot and anchor, help, control, Reset, error; replaces the hand-built `k-fld` / `set-row` rows on all 15 Settings pages.
- One save bar (M223): `useSettingsDraft` joins each page's draft to `SettingsDraftProvider` (`app/admin/settings/layout.tsx`); the frame shows "2 changes · Discard · Save ⌘S" and guards leaving. `SaveState` and the per-panel save pills are gone.
- Test action (M220): `useTestAction` + `TestAction` (status label OK · 412 ms / Failed · reason / Testing… / Not tested) on AI, Publish, Backup and the newsletter test email; `ok`, `testing`, `untested` and `planned` joined the status label kinds.
- One confirm with three strengths (M222): `useConfirm` takes `strength: "plain" | "name" | "passphrase"`. `DeployConfirm` and Tags' own review panel are deleted; delete a tag asks for its name, deploy and roll back ask for the passphrase and stay open with the server's reason.
- One list (M221): `SettingsList`, `SettingsRow`, `InlineEdit` (filter with typeahead, sort, select, inline rename, skeleton, empty state) on Tags, Redirects, Topics and the audit log; `filterAndSort` and `countListChanges` with tests.
- `Callout` (M232) for the deploy agent notices; hand-built empty states (`.empty`, `ax-empty`, `k-empty` in the Library, comments, guestbook, glossary and status) now use `EmptyState`; Library and series status pills use `StatusLabel` and the old `STATUS_PILL` is deleted.
- Stacked Settings (900px and narrower): the section rail is a wrapped row of chips instead of a 60vh scroller the panels overlapped; touch sizes are 44px.
- Checker: spec M223 (save bar) matches board 27 in both themes; `npm run review` on Settings: 0 errors at 1440, 820 and 390.



## 2026-12-20 — Refresh lane C: shell, nav and explore (boards 6, 7, 8, 17, 19, 29; plan M25, M46, M106, M107, M109, M111, M300–M305, M319)
- One page frame (M106, ADR-130): three modes from Settings > Appearance > Layout, which now has the board's sliders (Reading column, Left panel, Right panel), "Index pages" 1180 | 1440 | Full, "Panels on articles" Both | Left | Right | None and a live preview (`LayoutPreview`, `framePreview` in `lib/siteLayout.ts`). `PostRails` gets `right` (backend enum and settings-pack schema, additive). Rails use `--panel-l`, `--panel-r` and `--read-rail-l`; `.k-wrap` and `.ly-page` share `--frame-gutter`; the old `:has(> .rail)` column variants and the `.k-wrap.lg` size are deleted.
- Discover and Graph share Discover's rails (M107). Graph (board 19): title, one line and a find field on one row, ranked "where to start" cards with a status label, unboxed sections, a legend chip that opens the legend, zoom bottom right, the stat tiles gone. It keeps three panels (owner).
- Library area bar (M300–M305, M319): tabs with totals, a divider, tool icons (Calendar, Glossary, Guestbook with a waiting count only when notes need approval, Author tools), the tabs that do not fit fold into "More ▾", keys 1 to 6, one sliding pill; on a phone one scrolling row with a faded edge.
- Press-and-drag nav (M109): hold a tab (260 ms) or move 8 px and the pill lifts as a solid shape and follows the finger; release on a tab to go there, Escape cancels, taps and scrolling are untouched (`hooks/usePillDrag.ts`, `lib/pillDrag.ts`). On the area bar, the Library bar, the sub-tabs and the phone dock.
- Admin on a phone (board 7, option 1; M25): a "Site" button back to the blog and "+ New"; the search and mode toggle give way. `/admin/assistant` no longer lights the Library tab (`activeTab` matches the roots `/` and `/admin` exactly).
- Phone footer (board 8, M46): family chips, status, build, Sign in and Top. The newsletter field stays (it is the target of every Subscribe link and the phone header has no Subscribe button).
- Header at 761–1040px sheds the clock and timer widgets and the Subscribe hint and turns the search into an icon, so nothing runs over the area tabs (the review's overlap detector found it). Graph's head wraps on a phone.
- Diff checkers: spec for M300 (`parity/refresh/specs.mjs`); the overlap detector now ignores the part of a row that is scrolled out of its own scroll box.
- Board 20 (an Ask slot in every search): nothing to draw yet. The ⌘K palette already has its Ask scope and the board says the slot stays hidden until the assistant ships.

## 2026-12-20 — Reader: tile specs for the link and glossary cards; touch targets for read-first chips and presets
- `parity/refresh/specs.mjs` has M143 (link card) and M144 (glossary card), both passing `npm run parity:tiles`; the card parts carry `data-tile`. M181's figure card has no spec: the figure it needs lives in a post's stored HTML, which a test cannot add without breaking hydration.
- Read-first chips and the Aa preset chips get the 44px touch hit area like the other chips.

## 2026-12-20 — Reader: a post's history slider (board 29, M266)
- "What changed" has a slider over the updates that kept their words, oldest to newest: drag and the update's day, note and changed words show (struck and lit), above the list of notes, which stays. From two updates with diffs (ADR 138).

## 2026-12-20 — Reader: code theme, reading presets, system contrast, tab ring, heading scrubber, pinned figure (board 29)
- Aa has a Code row (Site, Light, Dark, Warm: M275) and Presets (M296): save the current look under a name ("Night code"), switch in one tap, remove the one in use. Per device, up to eight.
- "More contrast" in the system settings gives the same stronger text and lines as the popover's High contrast switch, with heavier control borders; Windows forced colours outline controls and keep the progress fills (M274).
- The tab icon is a ring that fills as a post is read (M268).
- On a phone, holding the right edge of a long post and dragging shows the heading under the finger; lifting jumps to it (M261).
- A figure named in the paragraph being read stays in view when its drawing has scrolled away: a card at the top right on a desktop, a thumbnail on a phone (M264). Aa's row labels are wide enough for "Paragraphs".

## 2026-12-20 — Reader: link and glossary cards, focus reading, sliding contents marker, wide and numbered figures (boards 22, 24, 26)
- Link previews and glossary terms are one small raised card (M143, M144): a strip in the topic colour, the title and "RUST · 9 MIN · READ" with the status label; the glossary card is "Glossary · TERM", the definition and "Open in glossary →" ("Open in wiki →" when a wiki page has that title). On a phone a press opens the link card (the tap that ends it does not follow the link) and a tap opens the glossary card.
- F turns focus reading on, as Z does (M147); the reading tools and the sheet say Focus.
- The contents rail has one marker that slides to the section in view, and the minutes left roll when they change (M113). A selection in a post takes the topic colour (M148).
- Tables that overflow the column, diagrams drawn wider than it and `:::diagram-sequence wide` use the frame's width on windows from 1100px (M180).
- `:::diagram "Caption"` is a numbered figure: "FIGURE 3 · THE CAS LOOP" under it, "Figure 3" in the text links to it and shows it on hover (M181, renderer 13, ADR 134). M151 already exists (size and blur-up placeholder at upload).

## 2026-12-20 — Reader: read first and level (M176), dark-mode images (M150), series place in the contents sheet (M146)
- A post can list up to four posts to read first and a level (beginner, intermediate, advanced). The editor's Document tab has both fields (`metadata.readFirst`, `metadata.level`; no migration); `GET /api/posts/<slug>` returns `read_first` resolved to published posts in the author's order, and the reader draws them as chips above the cover with the level beside them (ADR 133).
- `html[data-scheme]` (`light` or `dark`) is set with the theme before first paint. In dark mode, images in a post are dimmed a little and diagrams (SVG) are inverted; hover or press restores them, and the sepia page tone leaves them alone.
- The contents sheet shows the series line first (name, Part n of N, step dots) and links to the series; the bar keeps the section label from board 5.

## 2026-12-20 — Reader sweep at 390 / 820 / 1440 / 1512, both themes
- Wiki outline rows on a phone are 44px touch targets. Overlap findings left as they are: collapsed `:::details` bodies and code rows the detector measures although they are clipped, and the 820px header (areas nav against search and timer), which belongs to the shell lane.

## 2026-12-20 — ⌘K offers the assistant's actions and an Ask row (refresh lane E, M102)
- For the signed-in owner with the assistant on, ⌘K lists "On this post" (editor and reading pages) or "On this page" first while nothing is typed: the page's own assistant actions from `lib/agent/actions.ts`, the same list as the panel's chips ("Check all links" says "runs in the tray"). Choosing one opens the panel and sends it; an action that ends in an open sentence ("Find drafts about…") fills the panel's box instead (`DockRequest.draft`).
- Typing anything puts "Ask: <what you typed>" first in All; ↵ moves the question to the ✦ Ask tab. An answer there gains "Open in panel →", which opens that conversation in the docked panel.
- Not built from board 16's palette tile: the answer and source chips inline in All (the answer lives in the Ask tab), and ⇥ as "open in panel" (⇥ still moves between scopes).

## 2026-12-20 — Reader, refresh board 26 (plan M179, M182, M183)
- Aa > Paragraphs: Tight | Normal | Airy scales the gap between paragraphs (`paragraphSpacing` in the reading prefs, `html[data-paragraph-spacing]`); Normal is the board's 18px (14px on a phone) (M182).
- Phone tables keep their first column in place while the table scrolls sideways (M179). Post titles and section headings balance their lines so no word is left alone on the last one (M183).
- Left for the owner's call or other lanes: M146 (a series bar in the phone header competes with board 5's section label), M150 (needs one reliable dark marker on `html`), M151 (backend sizes at upload), M152 (search), M176 (needs a "read first" field on posts), M180/M181 (wide figures, numbered figures: renderer).

## 2026-12-20 — Reader, refresh board 15 (plan M84, M86, M88)
- Contents sheet: minutes per section ("2 min", a green tick for sections already read), shared out from the words each section has (`lib/sectionTimes.ts`). Wiki pages now carry `id="reading-target"` like posts, so their progress is the article's, not the page's (M84).
- Aa > Page: Site | Sepia. Sepia is the warm paper of Zen's Paper page, on reading pages only (`pageTone` in the reading prefs, `html[data-page-tone]`) (M86).
- End-of-post subscribe says what the email is: "Next up: “…”" for a series part, else what every email carries; title reads "Get the next part by email" on a series (M88).
- Already on master and left alone: link to a passage with a text fragment and the quote card (M85, `Highlighter`), close matches on the 404 (M87, `Suggestions`).

## 2026-12-20 — Page speed: load heavy code on demand, unblock first paint, cache feeds and uploads (ADR-131)
- Report with the method, before/after numbers and what was left alone: `docs/perf/page-speed-2026-12-20.md`. First paint 2.76 s to 1.2 s (simulated mobile); Home script 997 to 635 KB; the editor is ready in 0.7 s instead of 2.8 s (2.4 s instead of 13 s with the CPU throttled 4x).
- Cover drawings load through `next/dynamic` only where a chosen cover is shown; `lib/cover/spec.ts` parses a stored cover without the catalogue (`parseCover` in `schema.ts` stays the catalogue-checked one for the editor and AI answers); `DrawnCover` is the drawing, `CoverArt` its on-demand wrapper with a `fallback` for a motif with no drawing. The editor's catalogue tiles draw when scrolled near.
- `PaletteLauncher` loads the ⌘K palette when the page is idle or at the first ⌘K; the code project reader loads only for posts with a `:::codebase` block.
- `FontStylesheet` adds the Google Fonts stylesheet by script (never render-blocking) with a `<noscript>` link. `ThemeBootScript` and `FontStylesheet` answer only the first flush: the theme script had been repeated nine times in every page.
- `api/revalidate.rs`: ETag and 304 for the feeds, the sitemap and the search index (replacing the index's own hash code); feeds reusable for 5 minutes. Uploads are `immutable` when found.
- Home CLS budget 0.01 to 0.015 (the font swap now lands after first paint).

## 2026-12-20 — The assistant leaves its floating window: docked panel, phone sheet, jobs tray (refresh lane E, board 16)
- The floating chat is gone (`FloatingAssistant`, `lib/floating/panel.ts`, the `.ag-fl`/`.ag-fp`/`.ag-lch` styles, the editor's float-clear signal). In its place (`AssistantDock`, `DockChat`): a 380px panel under the header that the page makes room for from 1400px up (narrower windows get the panel over the page's edge, with a shadow, because the pages' breakpoints follow the window), and on a phone a full-height sheet with a scrim and a drag-down grab bar. Open state is remembered on a desktop (`genuine:assistant.dock`); a phone starts closed and closes on navigation. ⌘⇧A toggles it, Esc closes it.
- Header: two `IconButton`s after the bell, ✦ (violet badge = changes waiting for you; panel mark states from `AgentMark`) and the jobs list icon (blue badge = runs going). Between a phone and 1240px the header has no room, so the jobs button and "View the site" give way and the tray opens from a Jobs chip in the panel.
- Jobs tray (`JobsTray`, `GET /api/admin/agent/jobs`): running rows with a progress bar, the tool's last note and Stop; rows waiting for you with Review (opens that conversation in the panel); what finished in the last day. Polled every 3 s while something runs or the tray is open, 30 s otherwise (`lib/agent/jobsStore.ts`).
- Run card (`RunCard`): "Run N", its state, tokens, Stop while it streams, and one row per tool step with its time. For the times the wire gains a `tool_done` frame (`agent-wire` contract 0.5.0, `ChunkSink::tool_done`); `Hub::live()` lists the running runs with their steps and last progress note.
- Proposal card (`ProposalCard`) follows board 16 (Accept, Reject, Try again; hovering Accept says exactly what it does). "Looking at" chip names the page (`lib/agent/looking.ts`) and is sent with the message.
- Tile specs M99 (panel) and M100 (tray) in `frontend/parity/refresh/specs.mjs`. Known differences: no Pause button (now built, see the Pause entry above), the board's "verified" tag (nothing verifies a proposal yet), "Library · 1 selected" (the Library does not report a selection yet), lane 0's `AgentMark` for the plain ✦.

## 2026-12-20 — Reader motion: copy check, heading sweep, anchors (plan M70, M71, M166)
- Copy buttons (code blocks, heading "#", end bar) turn into a check that draws itself and change back after 1.2 s (`lib/copyCheck.ts`, `.k-chk`); it sits still under Reduce motion.
- The heading you land on from Contents gets an accent underline that sweeps across its text and fades (`:target`, M70). The heading "#" slides in on hover (M166).

## 2026-12-20 — Three sample code-project posts, and the bugs they showed
- Why: the owner asked for posts that exercise the new multi-file code viewer, in the reader and the editor, to find bugs. They are demo rows (`origin = seed`, ledger key `demo:code-project-posts`), so they stay with the sample content and are removed by the sample-content switch.
- Posts (`infra/seed_posts/`): "A ring buffer in Rust, file by file" (runnable, five files, `ins=` markers, a README that holds a fence, a warning the compiler prints on purpose), "A token bucket rate limiter in Python" (runnable, a package with folders, a `highlight=` line, steps across three files) and "A key-value store that survives a restart" (Go, view only, nine files in three folders, `ins=` and `del=` markers). A renderer test fails if a step names a missing file or a line past the end.
- Fix: a compile error or traceback in a project's Run output names a file; `src/ring.rs:21:12` and `File "limiter/bucket.py", line 12` are now links that open the file and light the line (`lib/codeProject/outputLinks.ts`), as the Codebase board draws them. The output panel is `role="log"`, as CODEBASE.md says.
- Fix: in the editor, `.ed-ws button { font: inherit; border: 0; … }` outranked kit classes on buttons, so the code project's Back/Next/Play controls were bare text, the "Readers can run it" switch read at 17px and the Visual/Markdown and Post/TIL/Wiki/Page segments lost their padding. The reset is now `:where(button)` (no specificity), so a class always wins over it.
- Not changed: see the list the thread sent back (block width in the reader, crowded editor header, duplicate keys in cover motifs).

## 2026-12-20 — Reader: owner's phone photos, finish moment (plan M72, M36)
- Wiki page on a phone: the book rail (filter field and book cards) no longer stacks above the title; the crumb and the prev/next cards lead to the book's pages, and the page gets the contents sheet and reading tools like a post. Page 1 of a book reads "Overview" on the prev/next cards (M36).
- "On this page" drew a solid green block on touch screens: the 44px hit-area `::before` that every link in a side rail gets replaced the outline's 2px rail bar. The bar is now the link's `::after`.
- A topic on the accent tone (Rust) pointed `--t-rust` at `--acc` while its page set `--acc` to `--t-rust`: a cycle that dropped the accent on every Rust post (progress line, selection, finish ring). The accent slot now reads `--acc-base`.
- Reading bar without headings shows "Finished" at 90% instead of "100% · 0 min left"; before the first heading it says "Contents · n sections" instead of "0/n".
- Finish moment (M72, board 14): at the end of a read post a ring in the topic colour closes, a check draws, "Finished · n min" with the READ label fades up, 300 ms later the next step slides up and the top reading line fades. Once per post per device (`finish-seen`), still finished state afterwards, one moment at a time (`claimMoment`), instant under Reduce motion.

## 2026-12-20 — Refresh lane F, part 3: live Analytics motion (board 27, M236–M245)
- New events slide into the top of the live feed and a finished read gets a drawn check (M236); Reading now re-sorts with a FLIP slide and a changed count bumps once (M240). `useFlip` in `components/admin/analytics/liveHooks.ts`.
- The last 30 minutes are minute bars that slide left when a minute rolls; the newest bar grows (M237). Replaces the line.
- Every KPI and the reader counts roll to their new value, with "+3" for a rise (M238, `RollingNumber`); the first paint still counts up once.
- Charts glide to new values instead of jumping: a new point grows the line at its end, a range change morphs the shape (M239, `useTweenedSeries`, `blendSeries` and `resample` in `lib/admin/liveMotion.ts`).
- The live dot pulses once per message received, not in a loop, and says Connecting…, Live · busy, Live · quiet or Reconnecting… (M241).
- Server: disk, CPU and memory use one `Gauge`/level colour (warn 70%, limit 85%); gauges ease and crossing a limit flashes the row once (M242).
- Reading hours outlines the current hour and pulses it when a view lands in it (M243).
- Hover is calm: a number or chart under the pointer is held until the pointer leaves, touch is ignored (M244–M245, `useHeldWhileHovered`).
- All of it honours reduced motion. Board 27's live tiles are motion, not stills, so there is no pixel spec; `parity/refresh/live-analytics.mjs` sends three views and checks the dot, feed, roll and "+n".

## 2026-12-20 — Refresh lane A, part 3b: the Articles page on a desktop (board 4)
- `/writing` on a desktop is board 4: "All articles." at 38px with "25 posts · 9 read · newest first", a left pane (find field, then every topic with "3 / 8" read and a progress bar), one row of topic chips + "Unread only" + the Filters button + sort + view, and the posts as two-column cards (meta line with the READ / IN PROGRESS / NEW label, title, two lines of summary, a 64px cover, one progress bar). The four head tiles, the old rail (and its series list), the two filter bars and the old grid card are deleted.
- The Filters button opens the same sheet as the phone (centred on a desktop). Cards are the new default view, so `/writing` no longer needs `?view=grid`; List and Timeline stay behind the view switch (keys L, G, T).
- The publishing heatmap, Recently revised, Most read and Follow are not on the board; they now sit below the cards in one row instead of beside them.
- The cover sheet script waits for `.wri-card`.

## 2026-12-20 — Refresh lane A, part 3a: the Articles page on a phone (boards 11 and 4)
- `/writing` at ≤700px follows board 11 ("B improved"): the title with three big numbers (posts, read, reading time), a find field with the "Ask later ✦" slot, topic chips that fade at the edge beside a Filters button, then posts as rows under sticky month headers ("DECEMBER · 10 posts"), each row with the status label (READ, IN PROGRESS · 62% with a thin bar, NEW), "Showing 1–10 of 25 · 3 pinned above", and "Your reading" (26 weeks of the reader's own history) below. The head tiles, heatmap, rail and table are desktop-only now; Recently revised, Most read and Follow stay below the list.
- The Filters button opens a bottom sheet with read state, minutes, kind and sort (the controls the desktop bar spreads over two rows), live count on its "Show N posts" button, Escape and the scrim close it and focus goes back to the button.
- `formatHoursMinutes`, `readingStats`, `weeklyActivity` and `heatLevel` in `lib/writing.ts` (tested); the find field's text is one state shared by the desktop rail and the phone field (`useFilterText`). The empty list uses `EmptyState`.
- Layout review: the overlap detector now ignores the part of a box that an ancestor's overflow clips away, so a chip row that fades at its edge no longer reports its hidden chips as overlapping the button beside it.

## 2026-12-20 — Refresh lane A, part 2: Series on a phone (board 12)
- `/series` on a phone (≤700px) is a list of series cards, one tap target each: status label (Ongoing violet, Complete green) above the mono title, the pitch, numbered step squares (read green, current in the series colour, unread solid, planned dashed), part names (published bold, planned dim), and a 46px bar that says what to do next: "Start · part 1", "Continue · part 2 · 40%" (with the progress fill) or "Caught up · 1 of 1 out ✓" / "Finished". The bar opens the part directly; the rest of the card opens the series.
- `/series/[slug]` on a phone is the same card without its caption, then one row per part (number, title, topic · minutes · date, READ / IN PROGRESS · % label), the next planned part as a SOON row, the others folded into one "+3 … planned" row, and a "Notify me when part N is out" bar (`FollowSeries bar`). The rail is hidden on phones; desktop and tablet are unchanged.
- `seriesCardView` and `plannedRows` in `lib/seriesView.ts` hold the card's logic (with tests); `StatusLabel` gets an `ongoing` kind. The empty list uses `EmptyState`.

## 2026-12-20 — Refresh lane A, part 1: Home lower half, series card, Home at 1512 (boards 1, 2, 3, 4, 18)
- Home "Most read · {month}" is the cover-card ranking of board 1 option B with A's rank numbers: the first post is a cover card, on a phone the rest are rows with a small cover, on desktop all three are cover cards. Ranks use `RankNumber`; each row carries topic, minutes and reads. `GET /api/popular` now also returns `views` (the board prints "612 reads"); it is the same count `share` was derived from.
- The lone "Show all N posts" button is gone: every Home section heading (`SectionHead`, mono 11px, rule, accent link) carries "All N posts →". Section gaps shrink (44px desktop, 24px phone).
- Series cards follow board 3: title and status on one line (Ongoing / Complete), each part a named box with "soon" inside its own box, one progress line (Not started / Reading · part n / Caught up / Finished) and one segment bar. `seriesCaption` and the old `k-card` use on Home are deleted.
- Latest posts on a phone are the shared post card of board 4: meta line (topic, minutes, date, status label), title, two lines of summary, one progress bar; the whole card is one tap target. The "✓ read" pill is now `StatusLabel` (READ / IN PROGRESS / NEW).
- Home at 1512 gets a third column beside the featured row (continue reading, most read in 30 days, series) and fills the screen (content 1432 wide); under 1500 the same three are the strip and sections lower down.
- Fix: the focus timer card's `.ft` rule also matched every post card's footer, so Home's and Writing's card footers were positioned absolutely and clipped; the timer card is now `.hd-ft`. Home's featured title link `.ft-go` (which shared a name with the timer's button) is `.ft-title`.
- Fix: `READ_PERCENT` lives in `lib/readPercent.ts`, so server components can import `RankNumber` and `postStatus` (they pulled `readHistory`'s hooks in).
- Checkers: `tiles.mjs` `boardStage` takes `boardNth` so the specs of boards 1 to 4, 11, 12 and 18 (several of one kind per board) can pick their element.

## 2026-12-20 — Library on phone gets a search field (owner R40, board 13)
- Board 13 now draws a 44px search field with typeahead under the chip row (`.mx13-search`), and the phone Library builds it (`LibrarySearch`, the same `Typeahead` and recent searches as the desktop bar). The label is the touch target; the input keeps the board's 24px. Tile spec M52c.

## 2026-12-20 — Reader on phone, refresh board 5 (plan M22, M23, M28, M61–M64)
- Phone reading bar: the label names the section the reader is in with its place in the outline ("☰ Why not Rc<RefCell> · 3/8"); a tap opens the contents. The header (phone and desktop reading pages) slides away in 180 ms on scrolling down and returns on the first scroll up; the 2px progress line stays (`useChromeAway`, `html[data-chrome="away"]`, M63, M69).
- Nothing floats over the text on a phone: the reading pill is not drawn, its tools (Reading settings, highlights, Listen, companion, copy link) are 44px rows in the contents sheet, and the panels they open are bottom sheets. The contents sheet is redrawn to the board (opaque panel, 36×4 grab bar, minutes left, dot rows, A−/A/A+/Zen) and opens with the reader's section in view.
- Reader text: 18px near-white at 1.6 on phones with hyphenation, 14px paragraph gaps, bold lead-ins at 700, slimmer code chips (`box-decoration-break: clone`); desktop body 19px (M62). Aa sizes are now multipliers (`--px-scale`) of the base, and code stays at 13.5px (13px on phones) times the scale.
- Code blocks: "1 2 3" and "Wrap" buttons in every header, remembered per device (`codeLines`, `codeWrap` in the reading prefs, `auto` = phone: no numbers, wrapped); line numbers at full `--dim` contrast (M64); the name truncates before the buttons wrap.
- Renderer (version 12): a `<wbr>` after `::`, `_`, `.` and `<` in inline code over 16 characters, so a long path breaks instead of leaving a ragged edge (M22).

## 2026-12-20 — Refresh lane F, part 1: Library suggestion card (board 23) and Library on phone (board 13)
- Suggestion card (M141): the violet band, the second box and the "refresh" pill are gone. One card: "✦ Suggestion · GAP", "1 of 3", a 32px ↻ `IconButton` ("Show another suggestion"), the text fades out and in at the same height, "Start a draft" (green) and "Not now". ↻ walks through the cached suggestions without a new billed call; "Not now" drops one for the session; at the end the card says "That's all for now". `LibraryBrief` became `LibrarySuggestion`.
- Library at 900px and narrower (M52): a chip row (All, Drafts, Scheduled, then the collections with counts), a "This week" card (published since Monday with their reads, drafts in progress) and one list of rows (title, figure, status label and detail). The 60%-tall Collections rail (a scroll trap), the heading and the four tiles are not drawn there. Series and Wiki keep their own views under the same chips. Search, sort, saved views and bulk actions stay on the desktop layout; board 13 draws none of them on a phone.
- `weekSummary`, `phoneRowFacts`, `compactCount` in `lib/library.ts` with tests; `useMediaQuery`/`usePhone` in `lib/phone.ts`.
- Diff checkers: specs for M141, M52 (This week card) and M52b (a row) in `parity/refresh/specs.mjs`; `boardStage` lets a spec name a board part that has no tagged tile (boards 13 and 23); the tile checker compares `oklch()` colours as the pixels they paint, so a board written in oklch no longer differs from an app that resolves the token to rgb.

## 2026-12-20 — Editor on a phone: side panel sheet and asking about a selection (boards 21 and 9: M110, M47, M49)
- The editor's side panel is reachable on a phone: a bar above the keyboard toolbar (✦ AI, Checks with its count, Details) opens one sheet with the same tabs as desktop, half height with the text above it, dragged up for full, dragged down to close. Checks are cards with 44px actions; Details is five 44px rows (Slug, Topic, Series, Cover, Summary) that open the full Document form, plus read-to-end for a live post. `PhoneSheet.tsx`; the right pane is hidden at phone width.
- Selecting text on a phone shows one "✦ Ask about this" chip under the selection instead of the 455px bar; it opens a sheet with the context chip, an ask box and 48px rows (Rewrite, Shorten, Expand, Fix tone, Make a block, and Tools so no control is lost). `TouchAsk.tsx`.
- A proposed rewrite on a phone shows the whole diff in its card and Accept / Reject / ⋯ in a 44px bar above the toolbar; ⋯ holds Tweak and accept or reject all.
- The editor's title field has a label. `usePhoneEditor` (560px) is the one phone query for the editor.
- Parity tiles for board 21 added in `parity/refresh/specs.mjs`. Known differences from the board: the bar has 10px under it (the toolbar sits below, so the board's 24px home-indicator padding is not needed); the sheet's Review group and "Most re-read" row have no data source yet; check cards have no ¶ number because a check carries no position.

## 2026-12-20 — Editor: Visual / Markdown switch, phone save state (M299, M59)
- The Visual / Markdown switch in the open-documents strip ran its two words together: `.ed-ws button` resets padding at higher specificity than the kit's `.k-seg` buttons, so they had none. The strip now gives them the kit's 12px sides, and `.lay` (switch and panel toggles) is `flex: none` while the tab list shrinks and scrolls, so nothing squeezes the switch from 600 to 1280 px with one tab or six.
- Phone editor: closing a draft with unsaved changes asks "Leave without saving?" (Keep editing / Discard); tapping "not saved" opens the reason with Try again. `ConfirmRequest` gained `cancelLabel`.

## 2026-12-20 — Refresh lane 0: shared foundations (status label, rank, empty state, icon button, assistant mark, focus ring, motion tokens)
- Status label `StatusLabel` / `.k-status` (M111): READ, IN PROGRESS · n%, NEW, COMPLETE, DRAFT, SCHEDULED, LIVE, RUNNING, NEEDS YOU and more in one style (mono 800 11px, state colour); `postStatus` chooses the post label from the reader's percent. Lanes replace the old "✓ read" pill and the per-screen series words with it.
- Rank numbers `RankNumber` / `.k-rank` (M259, M260): 32px, or 36px for a list's first item, in the topic colour.
- `EmptyState` (M225) and `.k-empty` redrawn to board 27 (title 13/600, text 11.5, one button; the dashed box and icon tile are gone). The analytics "Charts appear" state uses it.
- `IconButton` (M226): `.hd-ib` moved from `_header.scss` to `_kit.scss` as the one icon-button shape, with the 32px (board 23) and 26px (board 27) sizes; the label is required and becomes the tooltip and accessible name.
- `AgentMark` (M276): idle, thinking (shimmer), working (ring with steps), needs you (amber dot), done (tick that fades); a still glyph with the state in words under Reduce motion; loops pause off screen.
- One focus ring (M161): `--focus-w` and `--focus-gap` tokens, one global rule; the duplicate global rules in `_a11y.scss` and the header and the forced 4px radius on focus are gone, and 14 hand-written 2px rings now use the tokens (so high-contrast mode's 3px reaches them too).
- Motion tokens (M174): `--dur-fast/--dur/--dur-slow` and `--motion-scale` in `_tokens.scss`, `lib/motionTokens.ts` for script with a test that they match; page-entrance, stagger and bump animations in `_motion.scss` use them, and a stagger stops growing after 8 items (M171). `claimMoment`/`releaseMoment` (`lib/oneMoment.ts`, one moment per screen) and `useLoopPause` (M172).
- Tabular numbers (M149): `font-variant-numeric: tabular-nums` on `.k-num`, tables, `time` and key/value rows.
- Tests: post status choice, rank format, motion-token drift, stagger limit, one moment at a time. Not done here (other lanes, as they rebuild their files): moving the 22 `.k-empty` and 16 `.hd-ib` callers to the components, `ax-empty` and the other empty styles, the Playwright motion test at 60 and 120 Hz (M173) and the raw-millisecond ratchet.

## 2026-12-20 — Assistant pages: title and transcript width (mobile plan P0: M57, M58)
- The Assistant, Inbox and Memory pages name themselves in the header (`HeaderPlace here="Assistant"`), so a phone no longer shows a blank title (M57).
- The feeds page's `.fd` rule (max-width 760px) leaked into the assistant's `.ag-cb .fd` transcript and narrowed it to 560px at desktop width; it is now scoped to `section.fd`, so the board class names the parity harness keys on stay unchanged (M58).

## 2026-12-20 — Diff checkers for the refresh build
- Tile parity checker (`frontend/parity/refresh`): compares a refresh board's tile with the app's version by pixels, item boxes, computed style and copy, and writes a board | app | diff image. Self-test runs in CI (`parity:tiles:selftest`).
- Review detectors gain `overlap`, `hit-area-overlap`, `tight-padding` and `misaligned`, with fixtures and self-test cases, so overlaps, crowded padding and almost-aligned blocks are found by a run, not by eye.

## 2026-12-20 — Refresh boards 1 to 30 land in docs/redesign (planning only)
- Redesign: boards `Refresh01` to `Refresh30` (phone and desktop upgrades, agentic cards, editor side panels, motion, settings and analytics), their plan `REFRESH-PLAN.md` and the build map `REFRESH.md` land in `docs/redesign/`. No app code changes; the build follows lane by lane.

## 2026-12-20 — Phone and reader fixes that need no board (mobile plan P0: M1-M7, M26-M36, M18a)
- Reader: progress reads 0% until the article has a height and re-measures when it grows (`windowScrollProgress`, a ResizeObserver on `#reading-target`, `load`), so a page no longer opens on "100% · 0 min left". Phone body is 16px and the title 28/1.08 as the Mobile board draws them. The contents sheet moves focus to the section you are in, keeps it inside, and gives it back to the opener; A−/A/A+ carry `aria-pressed`; the bar's button is named "Contents, 36% read, 2 min left"; the renderer's empty heading links are no longer tab stops.
- The header progress tip only shows inside an article, past 0%.
- Lists: a topic's "Start with" follows a series' part order, not its dates (a series written newest-part-first sent readers to part 8). Most read uses `k-stag`/`k-lift`. Topic lists write "Part 1 · From source to tokens" and keep dates on one line. /writing shows a live "N posts" under the filter. Wiki books label page 1 "Overview", the empty search has "Clear search", rows are 44px on touch.
- Touch and layout: `viewport-fit=cover` with `--safe-top` in the header height and the dock height built from the bottom inset; `dvh` in the five places that used `vh`; fields are 16px on touch (iOS zoom); one `KeyHint` for every shortcut hint, hidden under `(hover: none)`; `.k-seg` no longer scrolls by default (it clipped its own 44px hit areas); the 44px hit area now covers pagination, rows, reactions, the reading-bar button and more, and the primary buttons no longer clip it with `overflow: hidden`; one `useVisualViewport` hook (`--vv-top`, `--vv-height`) replaces the editor's and the search palette's copies; `$phone-max` / `lib/phone.ts` is the one phone width (the assistant page used 640, the dock 760); the assistant page height is built from `--nav-h` and `--dock-h`.
- Admin header between 761 and 1040px: the API chip, clock and timer, the wordmark and the "N" hint go and search becomes an icon, so the right-hand controls no longer run over the area tabs (the focus timer sat on top of "Analytics" at 820).
- Tests: `windowScrollProgress`/`elementScrollProgress`, `startHere` with a series, `listedTitle`.
- Not done: M2-style blanket hit area for every control (a rule on `button, a` would re-parent absolutely positioned children), so the list of classes grew instead; M53/M55 wait for the new agent design.

## 2026-12-20 — Assistant: operations as prepared actions (test mail, backup, GitHub sync)
- Why: AGENT-PLAN §60 T3. `newsletter.send_test` (mails a template to the owner's own address only; refused before the card when MAIL_FROM is not set), `backup.run` and `github.sync` (the content backup and the GitHub mirror, which commits only when something changed) in `infra/agent/operations_pack.rs`, each an Allow card. The tool domain for the mirror is `github` because `publish` is a reserved verb.
- No Undo: a mail, a backup and a commit have left the app. The journal records one sentence for each ("Sent 2 files to the GitHub mirror"), the What changed list shows it without an Undo button and the Undo route says why.
- Deploys stay a button in Settings > Deploy: the route asks for the owner's passphrase, which the assistant never has.
- Tests: a Postgres test with a recording fake (journal sentence, Undo refusal, template check), the domain roster tests, vitest for the Allow words and the list; live Gemini: the test mail is refused before any card.

## 2026-12-20 — Fix: block gutter, ghost text, selection tooltip, tables and the assistant on a phone
- Why: the owner's photos of the editor (buttons vanishing as the pointer reached them, labels on top of each other) and a request to look over every agentic screen for padding, alignment and overlap.
- **Block gutter** (`+` and `⋮⋮`): the buttons sat 6 px short of the column, so crossing that gap ended the hover and removed them. The gutter now spans the whole margin up to the column.
- **Ghost text actions** (Accept · Tab, Next suggestion) were absolutely placed under the line and covered the next block; they are now rendered into an in-flow slot after the block, like the rewrite cards. The inline `Tab` hint has space either side.
- **Selection tooltip** opens only for a text selection. A selected diagram, table or other block has its own toolbar, which the tooltip used to sit on. On a phone the bar wraps instead of running off the screen (it is measured, then placed), and its Make block / Tools menus put the hint under the label.
- **Tables in the editor** were unstyled (no padding, no borders, rows that did not read as rows) and their wrapper clipped the selected block's `TABLE` tag. The editor table now uses the published `.tbl-x` rules (one selector list in `_post.scss`), and the wrapper no longer clips.
- **Assistant page**: the chat shell was 150 px short of the real header, so its bottom edge sat below the window; on a phone the header wrapped "History" and "New chat" onto two lines and left the title one letter wide (the title now has a row of its own and the history list is placed over the grid rows under the header, so it follows whatever height that is). Memory and Inbox no longer squeeze their intro beside the "Assistant" link.
- **Floating assistant** keeps clear of the editor's status bar (`data-float-clear`, `FLOAT_CLEAR_CHANGED`), which its default corner used to cover.
- Not changed: the header's focus timer overlaps the Analytics tab at 820 px (site header, not agentic).

## 2026-12-20 — Editor: three readers, link suggestions, a share title, claim notes (W7, W5, W6, H6)
- Why: the rest of the writer bundle that can be built on the compose and review routes.
- **Readers** (§63 H6): AI tab chips "Skimmer reads", "Newcomer reads" and "AI reader reads". `POST /admin/ai/review` takes an optional `reader`; the model then reads each section as that reader and reports only where they get lost (new finding kind `flow`, quote copied from the section, no fix). The renderer's own checks are left to the editor's review. Same card, same section-by-section run and Stop/Read again as "Review the whole draft".
- **Suggest links** (W5): the model sees titles and tags of your published posts (the 40 closest by tag first) and the draft, and names phrases that could link to one. `placePhraseLinks` keeps a suggestion only if the slug is a real page, the phrase is in plain prose (not code, a heading or a link) and it is not this post; a phrase the model made up never reaches the card. Link applies a wikilink only while the text is still there; Link all goes last first.
- **Share title** (W6, ADR-126): `metadata.social.title`, the card's and `og:title`'s wording, is now an editor field (Document tab, Search engines) kept through saves, so the editor no longer overwrites it; the Social card tool keeps its layout and quote. The Metadata card proposes one for posts.
- **Claim without a source** (W7): a local note for a paragraph with a figure, a multiplier or an absolute ("never", "the fastest") and no link in the block, at most four. It says nothing about truth; the model's review checks facts.
- Tests: `placePhraseLinks`, `claimIn`, the share title round trip, and two Rust tests for the reader finding and request. Checked in a browser with the model mocked (reader card, links card, claim note, share row); the new cards are in the editor's side panel, which a phone does not show, so the W1 cards (canvas) were checked at 390 px instead and fit.

## 2026-12-20 — Assistant: resolve a review comment, show or hide the sample content
- Why: AGENT-PLAN §60 (T2 review comments, T3 sample content). `reviews.resolve_comment` (`infra/agent/resolve_pack.rs`, tier T2) marks a reviewer's comment resolved or open again through the editor's own route; the comment is found by id among the draft's review links, so no link token is ever handed to the model, and what the reviewer wrote is not returned either. `sample.set_shown` (`sample_pack.rs`, domain `sample`, tier T3) shows or hides the built-in demo posts, wiki and activity through Settings' route, so the app keeps its own featured-list bookkeeping.
- Both are journaled (`review_comment`, `sample` sides) and Undo is the other choice; a request that changes nothing is refused before the card. Admin roster is 49 tools, BUILT_IN is 18 contracts.
- Not built: replying to a reviewer (`POST /admin/review-links/{token}/comments`; a posted reply has no delete route to undo it) and marking notifications read.
- Frontend: Allow card words and What changed labels; vitest for both.
- Tests: two `assistant_undo.rs` cases (a comment no link has, the reviewer's words never returned, Undo and Redo; hide, refuse a repeat, Undo).

## 2026-12-20 — Editor: review before publish, slug proposal, unlinked mentions (W7, W6, W5)
- Why: AGENT-PLAN §34 W7, W6 and W5, the parts that need no model or only the compose route.
- AI tab chip **Review before publish** (`ReportCard.tsx`, `lib/editor/report.ts`): every check from the Checks tab ranked errors first, then warnings and notes, with its area (structure, links, media, style, directives) and a Go to that moves the caret to the block. It runs locally, so it works with the assistant off, and ends with a button that opens the publish dialog. `checks.ts` gains `area` and `pos`, derived from the check id by `whereOf`, so a check cannot have an area that disagrees with its id.
- **Metadata card** proposes a slug while the post has never been published (`slugMayChange`): the model reads the draft for a short address, `slugFrom` normalises it and `uniqueSlug` avoids every existing post. Accepting re-checks that the post is still a draft. Published addresses are never offered.
- **Unlinked mentions** (`lib/editor/linkSuggestions.ts`): the Checks tab notes where the draft names one of your published posts by its title without linking it (first mention per post, at most five, never inside code, headings or links) and a press on "link" applies the wikilink if the text is still there.
- Tests: vitest for the slug rules, report order and counts, `whereOf`, and the mention finder; checked in a browser with the compose route mocked.

## 2026-12-20 — Assistant: the newsletter digest setting and the Library's saved views
- Why: AGENT-PLAN §60 T2. `settings.set_digest` is a row in the settings table (`settings_pack.rs`, route `/admin/newsletter/digest`): switch the digest on or off and weekly or monthly; the read's extra figures (next send, counts) are dropped by the checked type, so Undo compares only the setting. Switching it on emails nobody by itself.
- `library.save_view` (`infra/agent/views_pack.rs`, domain `library`): saves a named Library filter or replaces the one with that name (case ignored), checked like the route (name 24 characters, status, sort, 200-character search). A refused request or an identical view never reaches the card. Undo takes a new view away, or saves the replaced one again (so it becomes the newest, as every save does).
- To find a view the Library hides (it lists the newest eight), `GET /admin/library/views?all=true` returns all; new owner route `POST /admin/library/views/remove` is Undo-only (classified EXCLUDED, the Library has no button for it). Admin roster is 47 tools, BUILT_IN is 17 contracts.
- Frontend: Allow card words and What changed labels for both.
- Tests: `tests/saved_views.rs` (hidden views listed, removal ignores case), `assistant_undo.rs` (refusals before the card, save, change, Undo both), the journal and Allow-card words in vitest.

## 2026-12-20 — Assistant: remove an unused file from the media library, with Undo (ADR-122)
- Why: AGENT-PLAN §60 T3 (media delete). `media.delete` is an Allow card; Undo must bring the file back byte for byte, which a journal row cannot hold, so the file is shelved, not deleted.
- `infra/storage.rs`: `LocalDiskStorage::shelve`, `unshelve` and `purge_shelves` move an upload and its resized copies to `.shelf/<name>/` inside the upload root. The uploads server refuses any dot folder (`reaches_hidden_folder`), so a shelved file is not served. The daily journal job purges shelves older than the keep time.
- New owner routes `POST /admin/media/shelve` (a tool route) and `POST /admin/media/unshelve` (Undo only, classified EXCLUDED); `MediaRepository::restore` puts the row back with its old upload time. The library's own Delete stays permanent and is now classified EXCLUDED for the assistant.
- `infra/agent/media_pack.rs` (`Upload` record, domain `media`): a file a post, cover or saved revision still shows is refused before the card. Journal side `{"media": fields|null}`; Undo and Redo use the shared record rule. Admin roster is 45 tools, BUILT_IN is 16 contracts.
- Frontend: Allow card words and the What changed label.
- Tests: storage (shelve and back, purge by age), the hidden-folder rule, a Postgres test for `restore`, and `assistant_undo.rs` (used and missing files refused first, removal, Undo keeps the upload time, Redo), vitest for the words and label.

## 2026-12-20 — Assistant: moderation as prepared actions, and a longer wait for rate limits
- Why: AGENT-PLAN §60 T3 (moderation) with the Allow card as the press. New tools `guestbook.approve`, `guestbook.delete`, `comments.delete`, `docs.remove_change_note` and `reviews.revoke_link` (`infra/agent/moderation_pack.rs`, new contracts `guestbook` and `comments`). Each is checked before the card, journaled and undoable: an approved note is un-approved, a deleted note, comment or change note is made again with its own id and date, a revoked review link is reopened. The link's token is never shown to the model.
- New owner routes for the inverses (`/admin/guestbook/{id}/unapprove`, `/admin/guestbook/restore`, `/admin/comments/restore`, `/admin/docs/{slug}/changes/restore`, `/admin/review-links/{token}/reopen`), all classified as Undo-only in `admin_ops.rs`.
- Privacy: what `admin.read` returns to the model no longer carries visitors' email addresses (`admin_ops::withhold`); visitors' text is outside text, so a run that read it asks the owner for every write.
- Rate limits: the runtime now waits out a provider rate limit up to four times (5 s, 10 s, 20 s, 40 s, or what the provider asks, at most 65 s) before the run fails; a provider hiccup still gets two tries and 20 s. Found live: a free Gemini key's per-minute limit ended five runs in a row.
- Tests: 3 Postgres tests for the restore routes, 3 more in `assistant_undo.rs`, the withhold unit test and the two runtime tests for the new count; live Gemini steps for approve and delete a guestbook note, delete a comment and close a review link (Allow, Undo, Redo); the change-note step is written but the key was rate limited when it ran.

## 2026-12-20 — References: Suggest more, searched in arXiv and OpenAlex
- **Suggest more** (board "references", Document tab → References): searches arXiv and OpenAlex for the post's title and first two tags and lists related papers with Add and Not relevant. Every result is a record the index returned, so title, authors and address are the index's own; results already listed under any spelling (including an arXiv paper's own DOI) are left out, and nothing is added until Add. Backend `POST /api/admin/references/suggest` (`ReferenceLookup::suggest`, one request to each index, 6 results each, a failed index is named instead of hiding the rest). T0 for the assistant, not audited.
- Not built yet from the board: the model's "supports this sentence" line, tying a reference to a paragraph, and the "searches today" budget (no model is called, so there is no cost to budget yet; add the counter when the model line is added).

## 2026-12-20 — References: Find in draft, with a lookup that fills title and authors
- **Find in draft** (board "references", Document tab → References): lists what the text already cites (links, bare addresses, arXiv ids, DOIs, RFC numbers, crates and npm packages its code blocks import), each with how it was checked, and adds nothing until Add (or Add the N). A paper, package or bare address is looked up as soon as the list shows; when the source does not answer, the row keeps what the draft said and the status says it could not be checked, never an invented title.
- Backend `POST /api/admin/references/lookup` (`infra/reference_lookup.rs`, at most 10 items): arXiv and Crossref for papers, crates.io and the npm registry for packages (fixed hosts, identifiers checked against each registry's grammar first, no redirects followed), and for pages `LinkChecker::fetch_page`, which reads the first 256 KB through the same address vetting, robots.txt and per-host delay as the link checker. Read-only: listed as T0 for the assistant and not in the audit log.
- Fixes found while checking in the browser: a style underline's popover closed the moment it opened (the grammar plugin's click handler closed it), and the kit's chips lost their border inside the editor.

## 2026-12-20 — Editor assistant: Turn into on a block, and writing style underlines
- **Turn into** (Block tab, on lists, directives and raw blocks; board "convert and make it visual"): the exact conversions apply as a preview with the rendered result and the changes, Accept or Back; conversions that need the model go through the composer; blocked ones are disabled with the reason. `lib/editor/convert.ts` gained `conversionInstruction`.
- **Writing style** (board "writing style"): the local rules now underline the draft with a violet dotted line (grammar keeps its wavy one), with a popover (Fix it, Rewrite the sentence for the ones only a model can fix, Ignore, Turn off this rule), a Writing style group in the Checks tab (counts per rule, Fix all for padding words, Review for the rest) and Settings → AI → Writing style (a switch per rule, kept in this browser).
- The Tools tab search is now a typeahead, and the convert chips use `data-tip` (both caught by the existing coverage tests).

## 2026-12-20 — Editor assistant: one tool registry, the Tools tab and the tooltip's Tools menu
- `lib/editor/tools.ts` is the one list of built-in tools (place, instruction, where the answer goes). The `/ai` menu now reads it (its own list in `compose.ts` is gone), so does the new Tools tab in the right panel (board "one list of tools": search, tools for the caret or selection first, the rest greyed with what they need) and a new Tools menu on the selection tooltip.
- New tools that run through the composer: Define this term, Transition, Complexity note, Explain the command, Explain the regular expression, TL;DR. Ids of the old `/ai` actions changed (`draft` is now `draft-section`, and so on); nothing else stored them.
- Why: the same actions lived in three places and the assistant could reach none of them; adding a tool should be one entry.

## 2026-12-20 — CI, tests and deploy: faster (ADR-127)
- Why: the owner wants lint, tests, deploy and development to be fast. Measured before: backend job 8 min (tests 4 m 47 s), backend image 5 min, a pull request's parity job 10 min (a cold 3 m 17 s Rust build every time).
- Integration tests share one Postgres per test binary and clone a migrated template per test (`backend/tests/support`, `agent-store-postgres/tests`), instead of a container and 85 migrations per test; `repo_integration.rs` lost its private copy of that code. Those binaries: about 87 s to about 19 s. No test was removed or weakened: all of them pass unchanged against the shared server.
- `ci.yml`: backend lint and tests, and frontend checks and build, are separate jobs; tests run against a pgvector service container; the Rust cache is saved only on master and shared with the parity job; the deploy job no longer sets up buildx.
- Release profile: `lto = false`, so the four binaries link in seconds instead of each re-running the optimiser, and `opt-level = 3` (owner: speed over file size and storage; was `s`). Cold release build on 4 cores: 6 m 09 s (thin LTO, `s`), 4 m 21 s (no LTO, `s`), 6 m 27 s (no LTO, 3); the library alone 70 s at `s`, 114 s at 3, so a code-only image build is about 45 s longer than at `s`. Binary 64 MB. The editor's WASM keeps `s`: browsers download it. Debug builds keep line tables for our crates only, now in `Cargo.toml`, not CI env vars.
- `just test-backend` (dev Postgres, no container per run); `just ci-local` runs the backend and frontend halves side by side.

## 2026-12-20 — Assistant: hooks around the model call, run cassettes (C3, C5, C6)
- Why: plan §62. A key pasted into a message went to the provider; there was no way to refuse a prompt or check an answer; a bad production run could not be reproduced without the provider.
- `Hook::before_model` and `Hook::after_model` (`hooks.rs`), run by the driver around every model call; a refusal ends the run as `refused` with the reason in the log. The scrubber masks its secrets in the prompt and the answer too. Tests: a pasted key is masked in the request the model receives, a refusing hook means the model is never called, refusal beats revision in any order.
- `agent_testkit::cassette::Cassette::from_log` builds a scripted model and replaying tools from a step log. Test: a run with a read and a refused call, replayed from its own log, ends in the same state with the same conversation.
- C6 (MCP packs) was already delivered by `agent-connect` (ADR-121). C4, A5 and C1 are not built yet; ADR-125 says why and what they wait for.

## 2026-12-20 — Phone: long code lines no longer grow on iPhone (the 2026-11-02 fix never shipped)
- **Root cause:** Next's default browserslist names desktop Safari but not iOS Safari, so Lightning CSS treated `-webkit-text-size-adjust` (read only by iOS) as unneeded and dropped it from the build, leaving `-moz-` and the unprefixed property. iOS kept autosizing every code line wider than its block (the long lines drew larger than the short ones). Confirmed on prod's stylesheet and by running the bundled Lightning CSS with and without `ios_saf`.
- **Fix:** `browserslist` in `frontend/package.json` = Next's defaults plus `ios_saf 16.4`, so the build keeps the prefixes iOS needs.
- **Why it kept coming back:** the smoke check read the computed style in Chromium, which supports the unprefixed property and accepted an empty value, so it could not fail. It now reads the shipped stylesheets and fails unless `-webkit-text-size-adjust: 100%` is in them.

## 2026-12-20 — Editor assistant tools: board, and the logic under references, style and convert
- Board `redesign/EditorAssist.dc.html` (AGENT-PLAN §64 and §65): one tool registry (Tools tab, tooltip submenu, a result as a diff), select anything (code, image, table, directive, Markdown view, phone, Suggest, Ask about this), references (find in draft, suggest from the web, citation mark, health), writing style beside Harper's, Edit with AI on admin forms and lists, convert and make it visual. Why: no screen is built without a board section, and none of these had one. Awaiting the owner's approval before any screen is built from it.
- `frontend/lib/editor/convert.ts`: the conversion matrix (C1) with exact conversions among lists, stacks, matrix, grid, signals, icon-cards and timelines (they need no model), and the meaning check (C4) that lists dropped and added statements. Why: most "make it more visual" requests are a change of shape, which should be instant and provably lossless.
- `frontend/lib/referenceDetect.ts` (R1): finds links, DOIs, arXiv ids, RFC numbers and the crates and npm packages that code blocks import, skips code and images, and skips what the post already lists under any spelling of the address.
- `frontend/lib/editor/styleChecks.ts` (G1 to G4): the local style rules, answering in the same text offsets as Harper so one mapping serves both.
- None of the three is reachable from the editor yet; each is wired when its board section is approved.

## 2026-12-20 — Assistant: tools can be told to stop and say what they are doing, threads remember what tools found, old run logs go (A4, A7, A8, C2)
- Why: plan §62. A tool whose time ran out or whose run was stopped kept working in anything it had spawned; a long wait showed nothing; a follow-up could not see what the last turn's tools had found; guests' questions were stored with no end date.
- `ToolContext` has `cancel`, `progress` and `budget` (`ToolContext::detached` for tests and direct calls). The driver cancels a call's token when it times out and every call's token when the run ends. Tests: timeout and Stop each tell a spawned task to stop; a tool sees the steps and tokens left; reports reach the client before the result; a 12 s call sends two heartbeats.
- New frames `progress`, `partial` and `heartbeat` (wire contract 0.4.0, schema regenerated); the browser reads and sets them aside until the "alive, never stuck" screen is built; the guest stream drops them.
- Migration 0088 adds `agent_thread_turns.findings`. A finished turn keeps up to ten shortened tool results from its log (`infra/agent/findings.rs`), left out when a call failed or carried outside text. A thread shows its newest four turns whole with those findings and shortens older ones to a line, dropping the oldest only past 24 000 characters.
- `infra/agent/retention.rs` deletes the step logs of finished runs older than 30 days, daily. The `agent_runs` row stays. The test needs the integration database, so CI runs it; the delete itself was checked by hand on a scratch database.

## 2026-12-20 — Editor: block diffs per block (W1) and the directive linter with rule-based fixes (W11)
- Why: AGENT-PLAN §34 W1 and W11 (board sections 11 and 13). Until now a rewrite was one card over one paragraph, an edit inside it dropped the suggestion, and the Checks tab showed a directive problem as a raw renderer message with a "show" button.
- W1: the AI suggestion state is a list of per-block proposals (`aiSuggestion.ts`), not one range. A selection across blocks asks about each prose block (three at a time, at most 12), each with its own card in the flow right after its block (a widget slot that React fills, so cards never cover text), word-level diff inline or side by side (Inline / Side by side, kept in `ed-diff-layout`), Accept, Reject and Tweak. Tweak and the first ask send the block and its two neighbours, not the draft. A block edited since is kept, marked "you edited this block", and diffed against what is now there. Accept all, ⌘↵, ⇧⌘↵, Esc; each accepted block is its own undo step. The old single `RewriteCard` and `.ed-aicard .tw` styles are deleted.
- Compose's plain-text task now includes `before` and `after` in the prompt when the caller sends them instead of the draft (respecting the "send only the selected block" setting).
- W11: new `render::lint`: every renderer diagnostic is classified as *mend* (misspelt directive name; a fence that never closes, closed before the next heading or, for a block that holds no blocks, before the next opener, code fences skipped), *assist* (a problem inside a block that needs a rewrite) or *yours* (stray closer, unknown name with no close match, nesting deeper than 3). `mend_directives` re-parses after each fix. The WASM module returns the sorted issues with every render and exports `mend_directives`. The Checks tab shows each with Fix, ✦ repair (the block goes to the composer, three rounds of renderer feedback, a card) or go to, plus "Fix N directives".
- Checked in a browser (Playwright) against a mock compose endpoint: three blocks, side by side, out-of-date mark, accept one, tweak, accept all, one ⌘Z per block; Fix on a misspelt directive. Not run against a live model.

## 2026-12-20 — CI: a test that hung master's backend job now waits for the owner's card
- Why: master's `cargo test --workspace` ran for 40+ minutes on every push (about 4 of 5 runs, also locally): `a_tool_that_asks_only_when_tainted_runs_at_once_until_the_run_has_read_outside_text` queued the owner's answer for call `c2` before `c2` existed, so the run dropped it and then waited for it forever.
- The test now releases the answer only once the run has asked the owner (`OwnerAnswersWhenAsked`, `AskedSink`), as a person tapping Allow on a visible card would. No product code changed.

## 2026-12-20 — CI: the Rust advisories job passes again, so master can deploy
- Why: the repo went public and Actions started jobs for the first time since the billing block; the `Rust advisories` job failed on 20 findings and the deploy job needs it, so nothing shipped.
- Lockfile bumps to patched versions: lettre 0.11.26 (SMTP and header injection), ammonia 4.2.6 (mutation XSS), serde_json 1.0.157, plus serde and pin-project-lite (yanked releases). Our own `zip` dependency moved 8 to 9 (epub export only writes, API unchanged).
- `backend/.cargo/audit.toml` ignores zip 7 and 8 (held by candle-core and harper-core, neither opens untrusted archives) and libsqlite3-sys (locked by sqlx but never compiled); each entry says why and what removes it.

## 2026-12-20 — Assistant: prepared actions (T3), documents and records first
- Why: AGENT-PLAN §60 T3 and the owner's decision (2026-12-18) that the Allow card in the chat is the press for publish and delete. The assistant can now propose `docs.set_status` (publish now, schedule for a time, or back to draft), `docs.delete`, `ideas.delete`, `glossary.delete`, `redirects.delete` (hand-made ones only) and `series.delete` (only with no parts). Each is checked before the card (the document exists, the time is in the future, nothing to change is refused), shows exactly what it will do, and performs the one named call only when the owner presses Allow.
- Undo: a deleted idea, term, redirect or series is made again; a deleted document comes back as a DRAFT from the copy the journal holds (revision history is not kept) and a redo removes it again only while nobody has written in it; a status change is put back, except that it is never put back to published, because subscribers would be emailed a second time.
- Rule in code: a contract or host tool at tier T3 must require the owner (`agent-domain` refuses to assemble one that does not), the admin audience's ceiling is now T3, and the setting "turn on and tell me" never reaches these (it only relaxes T2 preference tools).
- Frontend: Allow card words and What changed labels for each (`describeCall`, `labelFor`).
- Tests: 5 new Postgres tests (lifecycle with a mail counter, delete and restore, the four removals), the T3 rule in agent-domain, vitest for the words and labels, and live Gemini steps for a glossary term, scheduling a draft and deleting a draft (Allow, Undo, Redo each).
- Not built (T3 next): moderation (guestbook approve and delete, delete a comment), revoke a review link, remove a change note, media delete, newsletter test send, GitHub publish sync, backup run, deploys.

## 2026-12-20 — Assistant: journal retention, a daily limit, "turn on and tell me", and the outside-text rule
- Why: AGENT-PLAN §56 (retention), §60 T2 (per-day cap, "turn on and tell me") and §62 A6 (taint). Board section "Settings · AI · Changes the assistant makes". Defaults picked: Undo kept 30 days, 30 setting changes a day, the switch off.
- Settings → AI has a new panel with the three controls (`ChangesPanel.tsx`; `AiFeatures.journal_keep_days` 7 to 365, `setting_changes_per_day` 1 to 500, `settings_without_card`). A change older than the keep time is refused by Undo with a plain reason, and a daily job (`journal::spawn_compaction`) shrinks such rows to their summary line (tool, target, when); the documents' own revision history is not touched.
- The settings and dictionary tools stop at the day's limit in `preflight`, before the Allow card, and say so; taking a change back never counts.
- With "turn on and tell me" on, those tools carry `owner_when_tainted` instead of `requires_owner`: they apply at once and show in What changed with Undo. A contract that says `requires_owner` may be met by such a host tool (`check_host_tool`), never by one that never asks.
- Taint: `ToolOutput::outside` marks a result that holds text strangers wrote (`admin.read` does for comments, guestbook, discussions, review comments, analytics sources, errors, notifications, audit), the result event carries `outside_text`, and a run that has read one asks the owner for every `owner_when_tainted` tool from then on. `Run.outside_text` and `ToolOutcome::Ok.outside_text` default to false so old logs replay; the wire schema was regenerated and the contract version stays 0.3.0 (additive). The inbox lists calls that wait for either reason.
- Tests: runtime (a tool that asks only when tainted runs freely, then asks after outside text), policy, agent-core replay, `check_host_tool`, the read list, Postgres tests for compaction, expiry, the daily limit and the descriptors, vitest for the panel and the number parser, and a live Gemini step (switch on, a setting applied with no card, Undo takes it back).
- Not built: saved views and calendar slots (T2), per-part provenance (H8), a per-day limit for cards of other kinds.

## 2026-12-20 — Assistant: the proposal inbox
- Why: AGENT-PLAN §21, board section "Inbox". A change the assistant asked you to allow no longer exists only inside the chat it was asked in.
- `GET /admin/agent/inbox` (`infra/agent/inbox.rs`) reads the run log for each owner run still going and returns the tool calls of its latest model step that need your yes and have no answer; nothing is stored twice. The page `/admin/assistant/inbox` shows them with Accept, Review (the words of the change) and Discard, which send the same decision the chat's card sends. An Inbox link sits in the Assistant header.
- Tests: the fold (answered, refused by the pre-check, replaced by a later step), a Postgres test (an open run, an answered run and a stopped run), vitest for the rows, a live Gemini run (leave the chat with a change waiting, Accept it from the inbox), and no sideways overflow at 390 px.
- Not built: items from background runs and Claude Desktop (neither exists yet), the "out of date" marker and "Stage in editor" for published posts.

## 2026-12-20 — Assistant: Undo run and Undo to here
- Why: AGENT-PLAN §56 grouping, board section 34. A run with several changes can be taken back in one press.
- The "What changed" list shows **Undo run** when two or more changes are in effect, **Undo to here** on every change but the newest, and Undo or Redo as before. Changes are taken back newest first through the same one-change route, so every server check still applies; one that was edited since is left alone and named with its reason, and the rest still go (`undoMany`, `undoSummary` in `lib/agent/journal.ts`).
- Live run on Gemini: a run that sets the writing goal and adds a dictionary word, then Undo run restores both.
- Not built: retention and compaction, a page of its own, an undo that spans several runs.

## 2026-12-20 — Assistant: site settings and the writing checker (tier T2)
- Why: AGENT-PLAN §60 batch 2 / P4, the preference tools. Each one is behind the Allow card and Undo puts the setting back.
- `settings.set_theme`, `set_fonts`, `set_layout`, `set_navigation`, `set_profile`, `set_featured`, `set_topic` and `set_writing_goal` (`infra/agent/settings_pack.rs`): a table of settings, one recipe. The tool reads the value as the site serves it, lays only the fields sent over it (objects merge, a field the setting does not have is refused, not dropped), checks the result with the setting's own validation before the Allow card, writes the whole value through the setting's route, and journals the whole value before and after. A topic is found by its key and changed or added.
- `grammar.add_word`, `grammar.remove_word`, `grammar.set_rule` (`infra/agent/grammar_pack.rs`), journaled as the state of that one word or rule.
- The admin audience may now be given tier T2 tools (the assistant's `tier_ceiling` is T2); guests stay at T0. Two new contracts, `settings` and `grammar`.
- Undo refuses a setting the owner changed by hand since. Two Postgres-backed tests with in-memory routes, frontend wording for the Allow card and the What changed list, and three live Gemini runs (writing goal, code font, dictionary word: Allow, Undo, Redo).
- Not built: saved views, calendar slots, a per-day cap on T2 cards, the "turn on and tell me" setting.

## 2026-12-20 — Assistant: copy a document, draft from an idea, series from a template
- Why: AGENT-PLAN §60 batch 2, the T1 writes that create drafts. Nothing is published.
- `docs.duplicate`, `ideas.make_draft` and `series.from_template` (`infra/agent/drafts_pack.rs`), each behind the Allow card and journaled with what the draft held when made. Undo removes the drafts only while every one is exactly as made (a draft the owner wrote in is kept and nothing at all is removed), and a template series only while it holds exactly those drafts; undoing an idea's draft puts the idea back on the lane. Redo makes them again.
- New owner route `POST /admin/ideas/{id}/unpromote` (409 unless the idea still points at that draft), classified as excluded in the admin-operations table (Undo calls it, a model never does).
- One Postgres-backed test with in-memory routes covering all three, and a live run on Gemini for each (Allow, Undo, Redo).
- Not built: a stored proposal inbox.

## 2026-12-20 — Assistant: change notes, social card, review links
- Why: AGENT-PLAN §60 batch 2 (the rest of the T1 writes that edit one thing and can be taken back exactly).
- `docs.add_change_note` (published posts only; undo removes it, redo adds it again under a new id), `docs.set_social` (layout, card title, quote; undo restores the card, or the default card when there was none, which readers cannot tell from none; a card changed since is left alone) and `reviews.create_link` (a private read or comment link to a draft; undo revokes it, redo opens a new one with the same access and expiry). The link's secret token is never handed to the model: the owner copies it from the editor's Review links list.
- New shared `infra/agent/writes.rs` (`send`, `journal_change`); the series tools use it too. The "What changed" list offered no Undo for any `docs.*` tool except the text edit; it now keys on `docs.replace_text`.
- Three Postgres tests and a live run on Gemini for each (Allow, Undo, Redo, checked against the admin routes).
- Moderation (guestbook approve, delete a comment) stays T3: prepared for the owner, not a tool. Not built: series from a template, idea to draft, duplicate (they create drafts, so Undo would delete one), a stored proposal inbox.

## 2026-12-20 — Assistant: start a series, change it, choose its parts
- Why: AGENT-PLAN §60 batch 2 (series), with the same exact Undo as the other tools.
- Tools `series.create`, `series.update` (name, description, status, planned parts, completion note, outcome cards; a rename moves the address) and `series.set_parts` (which posts, in what order; moving a post from another series included). T1, Allow card is the press, checked first (no duplicate address, only posts, not already that order).
- Undo: fields go back through the same routes and a rename moves the address back too (`Record::key_for`); a series the assistant made is removed again only while it has no parts (`Record::removal_blocked`). A change of parts is kept as every touched post's place (series, position, label) before and after, because moving a post renumbers the series it left and removing one clears its label; new owner route `POST /admin/series/placements/restore` puts each back in one transaction and refuses (409) if any post was moved since. `Restored` is now shared in `infra/restored.rs`.
- Two Postgres tests (rename, redo, a part added since blocks removing; move between series with labels, undo, redo, a later move blocks it) and a live run on Gemini (create and set parts, each with Allow, Undo, Redo).
- Not built: series from a template (creates drafts), review links, moderation, a stored proposal inbox.

## 2026-12-20 — Assistant: rename, merge and remove tags, with an exact Undo
- Why: AGENT-PLAN §60 batch 2 (tags). A tag cleanup cannot be undone from the new tag names alone: it also writes alias rows (so old tag links keep working), moves aliases that pointed at an old spelling, and re-spells a document's other tags in lower case.
- `PgTagRepository::rewrite` now returns what it changed with the exact tag data before and after (per document and per alias row); `restore(expect, set)` puts it back in one transaction, only if the data is still exactly `expect`. New owner route `POST /admin/tags/restore` (409 with the reason when something was edited since); `POST /admin/tags/apply` answers with the before and after too (the Settings page only reads `changed`). `/admin/tags/preview` is no longer written to the audit log (it changes nothing).
- Tools `tags.merge` (rename is a merge of one tag) and `tags.remove` (pack `tags`, T1, Allow card is the press; checked first, so a tag nobody uses never reaches a card). Journaled; Undo and Redo put every document and alias back exactly; an edit since leaves everything as it is.
- Allow card and "What changed" wording; two Postgres tests (merge with moved alias and re-spelt tags, undo, redo, a later edit blocks it; remove) and a live run on Gemini through the chat (audit names the run on apply and on both restores).
- Not built: series tools, review links, moderation, a stored proposal inbox.

## 2026-12-20 — Directive repair: a misspelt name is mended, not re-asked
- Why: AGENT-PLAN §34 W11 (deterministic repairs first, model repair second).
- `render::catalogue`: `nearest_name` (at most two edits and under a third of the name; a tie is no answer), `corrected_line`, `repair_unknown_directives`. Only the name changes, never the body or arguments.
- Composer: after each model answer the renderer's "unknown directive" diagnostics are repaired and re-checked before a retry is spent, so `:::callou` costs no extra model round.
- Review: the renderer's unknown-directive finding now carries the fixed line as its replacement, so Accept works; "Accept all wording fixes" became "Accept all fixes" and takes directive fixes too.
- Tests: four in the render crate, two in `api/ai`; live step in `ai-flows.mjs` (no model call).
- Not built (W11 stays unticked, "partial"): unclosed fence, missing argument, bad nesting repairs; the editor-wide "Fix directives" button.

## 2026-12-20 — Checks: repeated words and reading grade
- Why: AGENT-PLAN §34 W7 P1 (deterministic checks for the review before publish). The Checks tab and the publish dialog already carried the structural checks; two local ones were missing.
- `lib/editor/readability.ts`: `repeatedWord` ("the the", a note per paragraph, fine if meant), `readingGrade` (Flesch–Kincaid over plain paragraphs only, silent under 120 words) and a note "Reads at grade N" above grade 14; plain prose adds "Reads at grade N" to the publish dialog's passed list. No model, no request.
- Tests: `readability.test.ts`, two cases in `editorLib.test.ts`. Seen in the real Checks tab (typed "the the", the note appeared).
- Not built (W7): claim pass, code-block results, reviewer for flow and transitions, the ranked report with "Go to", the "Prepared by the assistant" dialog.

## 2026-12-20 — AI tab: "Check metadata" (one card for description, tags and alt text)
- Why: AGENT-PLAN §34 W6 P1 (board section 14). The pieces existed one by one (summary chip, tag suggest, per-image "write alt"); now one card runs them together and each result is accepted or skipped on its own.
- `components/editor/MetadataCard.tsx`, `lib/editor/metadata.ts` (merge tags, measure the description against the 160-character limit, images without alt, title length note). Rows: Description (old struck, new shown, "n of 160 characters"), Tags (added to the ones on the document, existing tags preferred), Alt text per image (an image that changed or got alt text since is left alone). Under it the search result preview and a title-length note. Nothing is written until Accept; ⌘Z takes an accepted row back.
- Not built (W6 P2): slug (draft only), share copy and a social preview.
- Tests: `lib/editor/metadata.test.ts`; `ai-flows.mjs` opens the card against Gemini, accepts a row and closes it (`ONLY` now takes `a|b`). Checked on screen at the right panel's width (about 320 px).

## 2026-12-20 — The assistant can define glossary terms and set redirects, with Undo
- Why: AGENT-PLAN §60 batch 2, T1, same recipe as ideas. `glossary.add`, `glossary.update` (found by the term's name, ignoring case, so the model needs no id; defining a term twice is refused) and `redirects.set` (an old path to a new one; the app's own rename redirects are never overwritten; loops are refused by the route). All need the owner's yes on the Allow card and are journaled with Undo and Redo.
- The shared part moved into `infra/agent/records.rs` (the `Record` trait, `journaled`, `reverse`): a tool says how its record is addressed and the rule that a record changed since is left alone is written once. `ideas_pack` now uses it. Contracts `domains/glossary` and `domains/redirects`; the assistant's prompt names the tools.
- Tests: two more Postgres tests (term found by name, changed, undone; redirect set, changed, undone, automatic rule refused), label and Allow-card tests. `ai-flows.mjs` adds the glossary and redirect flows (Allow, Undo, Redo; passed live on Gemini, the idea flow re-run after the refactor).

## 2026-12-20 — The assistant can add and change ideas, with Undo
- Why: AGENT-PLAN §60 batch 2, second write tool group (T1). Ideas are additive and easy to reverse, so they are the next safe step after draft passages.
- `ideas.add` and `ideas.update` (pack `ideas`, contract `domains/ideas/domain.json`, tier T1, need the owner's yes on the Allow card). They go through the calendar's own routes (`POST`/`PUT /admin/ideas`), are checked with the domain's own `IdeaDraft` rules before the card is shown (a request the lane would refuse never reaches the owner), and write the action journal.
- Undo is shared now: `infra/agent/undo.rs` claims the row once, asks the tool's own `reverse` (docs or ideas) to put things back, and writes the inverse. An added idea is removed, an update put back; an idea the owner edited since is refused ("Nothing was changed"). Redo of a removed idea re-adds it under a NEW id, and the chain follows the new id (`mark_undone` takes the new target).
- `AdminDispatch` gained `write(verb, uri, body, run)` (POST, PUT, DELETE); `post` is a provided method over it.
- UI: Allow card words for both tools (fields on separate lines), What changed labels ("Added idea “…”", "Changed the note of “…”"). The assistant's prompt mentions the tools.
- Tests: three Postgres tests in `tests/assistant_undo.rs` (add, undo, redo with a new id, undo again; update undone but an edited idea left alone; preflight refusals), journal label tests, `describeCall`. `ai-flows.mjs` adds an idea through the Allow card, Undoes and Redoes it (passed live on Gemini).

## 2026-12-20 — Every change the assistant makes to a draft can be undone, and redone
- Why: AGENT-PLAN §56 (action journal), first slice. The owner allows a change on the Allow card; now there is an Undo for it that survives a reload.
- Migration `0087` adds `action_journal` (additive): one row per change with the words before and after (`{"text": …}`), `state` (`applied` | `undone`) and `parent_id`. `docs.replace_text` writes a row after it saves; a journal that cannot be written is logged and never fails the change.
- Undo is a new row that inverts the old one (the old row becomes `undone`, in one transaction with a compare-and-set, so two tabs cannot both undo); Redo is an undo of the undo. Undo looks for the put-in words exactly once, so a passage the owner edited since is refused with the reason and left alone ("Nothing was changed"). A deletion has no place to put the words back, so it offers no Undo and points to the revision history.
- Routes (owner only, in the access test): `GET /admin/agent/journal?run=` and `POST /admin/agent/journal/{id}/undo`. The undo saves through the editor's own save route as the owner on behalf of the run, so the audit log names the run.
- UI: "What changed" list under each finished answer (board section 34's list, one run's entries, no Undo run or Undo to here yet): `components/admin/assistant/Changes.tsx`, `lib/agent/journal.ts` (the chain logic is tested). `docs_pack` now takes the pool.
- Tests: `tests/assistant_undo.rs` (real Postgres: undo, second undo, redo, a later edit blocks the overwrite, deletion); `lib/agent/journal.test.ts`; the route-access test lists both routes. `ai-flows.mjs` clicks Undo then Redo and checks the draft each time (passed live on Gemini).

## 2026-12-19 — The assistant can change a passage of a draft, when the owner allows it
- Why: AGENT-PLAN §60 batch 2, first write tool. The owner's Allow card in the chat is the press (decided 2026-12-18).
- `docs.replace_text` (pack `docs`, contract `domains/docs/domain.json`, tier T1, needs the owner): the exact words to replace and what to put there, in a DRAFT. The Allow card shows them as a word diff; allowing saves through the editor's own save route (`POST /admin/docs`), so validation and revisions are the usual ones. Live and scheduled posts are refused with a reason (working copies, §39, do not exist yet). The words must appear exactly once; a retry after a saved change does nothing twice.
- New in the reusable crates: `Tool::preflight` (agent-ports). The driver runs it, and the schema check, before a call that needs the owner is shown; an `InvalidInput` answer goes to the model as the call's result and the owner never sees a card for a change that cannot be made (found by the first live run: the model guessed a quote, the owner was asked, the tool then refused). agent-core accepts that one answer for a call still waiting for the owner; any other result still cannot stand in for a yes.
- Attribution: the assistant's router now has the audit layer too, and a save the assistant sends carries `x-assistant-run`; the log reads `<owner> via assistant run <id>` (saving a document is otherwise not logged). Revisions have no source column yet.
- Prompt: the owner's assistant is told it may propose a draft change and may not publish, schedule, delete or send.
- Tests: replace_once cases, request carry-over, save as the run, live post refused, retry, preflight (tool); core accepts only the invalid-input answer before the yes; runtime shows no card and the model hears why; `describeCall` word diff; audit classifies an assistant save. `ai-flows.mjs` drives it (card with a word diff, draft unchanged before Allow, changed after) and takes `ONLY=` to run one step.

## 2026-12-19 — Rewrites show only the changed words; `/admin/ai/suggest` is gone; related posts no longer crash
- Why: the last old AI path. AGENT-PLAN §64 S1 / W1: a rewrite should be read and decided word by word, not a struck paragraph followed by a new one.
- Selection actions (Rewrite, Shorten, Expand, Fix tone) draw a word-level diff in the text: only the words that change are struck and added (`lib/editor/wordDiff.ts`, `diffDecorations` in `extensions/aiSuggestion.ts`). The card has Accept (⌘↵), Reject and a Tweak field ("plainer"): each tweak asks again from the original text with all tweaks so far. One paragraph at a time; several blocks and the side-by-side view are not built.
- `POST /api/admin/ai/suggest` and `api/ai/suggest.rs` are deleted. Its plain-text jobs (title ideas, summary, alt text, tags, tighten a section, continue a paragraph, a draft from notes) call `POST /api/admin/ai/compose` with `text_only: true`: one answer, no directive reference, no site retrieval, no repair rounds; same admission, usage log and "send only the selected block" setting. `session.ask` in the editor uses it.
- Fix (found by the live run): `get_vector_neighbours` returned NULL for "same series" when the neighbour was in a series and the post asked about was in none, so every post page answered 500 once embeddings existed (after the owner's reindex). Now `coalesce(..., false)`. Test `tests/related_posts.rs` (real Postgres) failed before the fix.
- Tests: word diff (6), decorations over split text nodes (2), compose text prompt (1), related posts (1). `ai-flows.mjs` now asserts the diff is word-level and drives Tweak and Reject.

## 2026-12-19 — The editor and ⌘K chats run as assistant turns; the old chat is gone
- Why: AGENT-PLAN §41 decided chat and run history are one thing, and the old chat (`ai/chat.rs`, `ai_conversations`) lived beside the assistant's threads. Owner: "ok do it" to retiring it.
- The editor AI tab's chips and ask box and ⌘K's ✦ Ask now start assistant runs (`lib/agent/ask.ts`, `askAssistant`). `POST /api/admin/agent/runs` takes an optional `context` (the open draft): background for that turn, in the same message as the question so "this draft" means the open one even in a long thread, cut to the context window, kept out of the conversation. The assistant can also search the site with its own tools; answers no longer carry source chips.
- Migration `0086_copy_ai_chat_into_agent_threads.sql` copies every old conversation into `agent_threads` and `agent_thread_turns` (one turn per question, its answer, `stopped` when it had none). Inserts only, safe to run twice; the old tables are no longer read and are left as they were. Test `chat_copy`.
- Deleted: `api/ai/chat.rs`, `infra/ai_chat.rs`, the `AiChatRepository` port, the four `/admin/ai/conversations` routes and their client calls, `chat_complete_with_tools` and the two rig tools behind it (`PostSummary` stays for the assistant's site pack), the Ask switch (the `ask` feature is kept as a variant so a stored switch and old usage rows still read, and is no longer listed; the usage list calls old rows "Ask (older chat)"). ⌘K Ask is gated by the Assistant switch now.
- The ⌘K history ✕ archives a conversation (the Assistant page's own history) instead of deleting it; "↻ Again" asks the last question again as a new turn.
- Not retired: `/admin/ai/suggest` still serves the field tasks (titles, summary, tags, alt, tighten, continue) and the selection tooltip; its replacement is the W1 block diff (§64 S1), not built. Noted in the plan.
- Live: editor chat answered about the open draft in about 2 s and kept its thread; ⌘K asked twice, listed 28 earlier conversations (8 copied); `ai-flows.mjs` gained a ⌘K step and passed.

## 2026-12-19 — AI: review the whole draft
- Why: "check my post" was one chat message over part of the draft, answered in prose, with no per-word fixes and no look at code or directives. Owner: "can AI verify my post fully and provide per word suggestions else it's useless, including code and other directives".
- New AI tab chip "Review the whole draft" (board section 37). `POST /api/admin/ai/review/sections` splits the draft at headings and, in long stretches, at blank lines, never inside a code fence or `:::` block, and returns the renderer's own complaints with the section they fall in (no model). `POST /api/admin/ai/review` reviews one section (facts, code, directives against the catalogue reference, wording) and returns findings as an exact quote, a replacement (or none when unsure), a kind and a severity. A quote that is not in the section is dropped, so the model cannot invent text.
- The editor reads sections two at a time (free-key friendly), shows findings as they arrive, a failed section can be read again alone. Accept rewrites just those words (directive source included, through the find-and-replace code); Show draws the change in the text with the existing inline diff; Dismiss hides it; "Accept all wording fixes". A model finding that carries a fix replaces the renderer's bare complaint about the same words.
- It cannot run code or browse: a doubt comes back as "not sure". Grammar and spelling stay with the Harper underlines.
- Tests: 6 backend (splitter keeps fences and directives whole, quote validation, answer parsing), 7 vitest (placement after the section heading, replace just the quote, ordering, failed section read again, abort, renderer complaint folded into a model fix). Live: seeded errors found in a real Gemini run (wrong Vec claim, out-of-bounds index, wrong version, `teh`, bad `icon-cards` syntax) and accepted in the real editor.

## 2026-12-19 — AI: long drafts keep their start, headings and end
- `fit_context` no longer keeps only the first 20,000 characters of a long draft for field tasks (titles, summary, tags, tighten, continue): it keeps the first 9,000, the headings of what is left out and the last 7,000, so the conclusion is seen too. Chosen over picking passages by embedding: it needs no model call, so it spends nothing on a free key and adds no latency. Tests: `a_long_draft_keeps_its_start_its_headings_and_its_end_within_the_window`, `trailing_chars_cuts_on_a_character_boundary`.

## 2026-12-19 — Gemini embeddings
- New embedding provider `gemini` (`gemini-embedding-001`, asked for the same 1,024 dimensions, so the `vector(1024)` column and every stored row stay valid). With no key of its own it borrows the chat model's Gemini key (`load_settings` over `load_stored_settings`; the borrowed key is never written to the embedding settings), or `GEMINI_API_KEY`. Why: the owner's key is Gemini, and Voyage and OpenAI were the only providers, so "Posts to link", Ask and meaning search had no site context.
- Reindex and the save hook embed in batches sized per provider (20 chunks for Gemini, whose free tier allows 30,000 tokens a minute) and wait out a 429 using the provider's `retryDelay` (up to 4 times, at most 65 s each). Before, a rate-limited group was counted as failed and never retried: 30 of 51 pages failed on a free key, 51 of 51 succeed now (live run).
- Settings > AI > Embeddings: Gemini option, the model fills in per provider, key placeholder per provider, and a note on the borrowed key and the per-minute limit.
- Tests: `embedding_shared_key` (2, real Postgres), `rate_limit_pause` (4), wire string of the new kind.

## 2026-12-19 — AI: long posts and free-key rate limits
- Fix: editor field tasks (titles, summary, tags, tighten, continue) refused any draft over 20,000 characters with a 400, and a 24-minute read is over 30,000. The draft sent as background is now cut to the window (`fit_context`) instead of refused. Checked live with a 47,000-character draft.
- Rate limits (the owner's Gemini key is a free one): a model call that fails before it has said anything with a 429 or a provider hiccup is waited out and tried again, twice in an agent run (`MODEL_RETRIES`, waits what the provider asked for, at most 20 s, Stop still works while waiting) and once in the single-shot AI calls (at most 15 s). Tests `a_rate_limit_before_any_text_is_waited_out_and_tried_again` and `a_rate_limit_that_does_not_clear_ends_the_run_after_two_retries`.

## 2026-12-19 — Agent: connector and MCP clients (ADR-121)
- New crate `agent-connect` (layer `connector-adapter` in `scripts/check-agent-crates.py`): web API client and MCP client over streamable HTTP behind the contract's `Dispatch`. https only, no redirects, `allow_paths`, secret in one header, time and size caps, concurrency and per-minute limits, pinned MCP schemas checked against the server at connect. 12 tests against real local servers.
- `Target::Connector`/`Target::Mcp` carry the domain. genuine.dev: `AGENT_ALLOWED_ORIGINS`, `AGENT_SECRET_<NAME>` (owner only); the owner's audience may use connectors (`max_effect` external).
- The agent check no longer reads the HTTP verb `POST` as the host's word "post".

## 2026-12-19 — Agent: per-audience route grants, the router port, extra contracts from a folder (ADR-120)
- `agent-domain`: `HostBindings.read_prefixes`/`write_paths` replaced by `reads`/`writes` (`PathGrant`, exact or prefix, per audience); a tool open to an audience nobody granted its path is refused with the audience named.
- genuine.dev: `RouterPort` (owner token or none, one audience each) replaces `RouterDispatch` and is both the contract `Dispatch` and the admin pack's dispatcher; `LateRouter` attached in `server.rs`. Public reads and every admin READS template are granted by exact path.
- Migration 0085 adds `agent_runs.agent` (nullable), so a restart carries a run on as the agent it started as.
- `AGENT_DOMAINS_DIR`: extra contracts read at boot through `DirFiles` (confined to the contract's folder); a broken one is logged and skipped. `POST /api/admin/agent` accepts `agent` to run any admin agent of a loaded contract.

## 2026-12-19 — AI fixes found by running the flows live, and runs that survive a restart
- Fix: "instruction must be at most 4000 characters" came from the cover picker, which put all 349 cover options (33,000 characters) in the instruction every time a post opened in the editor. The options now travel with the article (`COVER_OPTIONS`) and the instruction is short (`lib/cover/ai.ts`, test `keeps the instruction short`).
- Fix: Settings > AI "Test" asked for 4 tokens; Gemini 3 spends them thinking and failed with `finish_reason=Length`. It now allows 64.
- Fix: the assistant refused a pasted section over 4,000 characters; the limit is 20,000 (`checked_prompt`), and the memory search uses the first 1,000 characters of the prompt.
- Compose, suggest and chat wait at most 85 s (`within_budget`) and then answer with "The AI did not finish within 85 seconds…" instead of the gateway's silent 100 s timeout, which the editor could only show as "took too long". Usage labels are trimmed to 80 characters.
- Runs survive a restart (AGENT-PLAN §62 B3, A2, A3): migration 0084 adds `audience`, `owner_id`, `state`, `ended_at`, `resumes` to `agent_runs`; on boot the owner's unfinished runs are resumed (at most twice, claimed with a compare-and-set so two servers cannot both take one); on SIGTERM the server stops new runs and waits up to 20 s for live ones. A turn is no longer closed by a dropped watcher, so a restart leaves it running. Verified live with `kill -9` mid-run.
- New standing checklist `docs/AI-LIVE-FLOWS.md` and the script `frontend/parity/live/ai-flows.mjs` (every editor AI action, assistant page, floating panel and guest helper through the real UI against a real provider).

## 2026-12-19 — Agent: cached reads, set in the contract (ADR-119)
- `tools[].cache` (format 1.2): `ttl_seconds`, `scope` (`audience` or `run`), `max_entries`. Per-audience caches inside each tool instance, reads only, errors never kept, `Domain::cache_stats`, `HostBindings.clock`. Eight new tests (76 in all) and bench `one_cached_call`.
- genuine.dev: `site.list_recent` caches 30 s and `site.search` 60 s; the guests' roster is built once at boot (`AgentDomains::built_in(&pool)`) so visitors share the caches. The notes example now caches `notes.search`.

## 2026-12-19 — Agent: the assistants run from JSON contracts (ADR-118)
- New `backend/src/infra/agent/domains/` with four contracts (`site`, `memory`, `admin`, `assistant`) and `infra/agent/domains.rs`, the host's side: audience limits, routes, memory scope and which coded tool each audience may have. `assistant::assemble` now takes the contracts and an admin dispatcher (a guest's refuses everything) and gets tools, packs, the compiled agent and the system prompt from `AgentDomains::roster`.
- Removed: the two agent spec TOML strings, the two system prompt strings, the `PACK_TOML` of the site, memory and admin packs, `tool_list`, `pack_set`, `Audience::caps` as `HostCaps`, and their tests (rewritten against the contracts in `domains.rs`, 8 tests). `AppState.agent_domains` holds the parsed contracts. `agent-domain` is a dependency of the app.
- Behaviour is unchanged: the owner still gets 5 tools (site, memory, admin), a guest 2, with the same limits and prompts.

## 2026-12-19 — Agent: a `host` tool takes its text from the host (review item 7)
- A tool bound to `host` may leave out `description` and `input_schema` and gets the host tool's own; when given they must match it, and `timeout_ms` / `output_cap_bytes` must be left out. Every other tool must have a description and an object schema. This lets the built-in tools move onto contracts without writing their text twice. Three new tests (68 in all).

## 2026-12-19 — Agent: contract hot reload, diff and quotas (ADR-117)
- `DomainHandle` (`arc-swap`): lock-free reads of the live domain and an atomic, checked `reload` that refuses another domain or a version that does not go up; `Domain::diff` says what a new contract adds, removes and changes, per kind, plus whether settings changed. Runs in flight keep the domain they began with.
- `runs.quota` per audience (runs, tokens and cost per day, tool calls per minute), at most the host's ceiling (`AudienceCaps.quota`), read with `Domain::quota_for`. Contract format 1.1. Examples updated: `notes.domain.json` now has an MCP connector with a pinned schema and quotas. Eight new tests (65 in all). B17 now 3 tools 21 µs, 100 tools 690 µs (reload fingerprints), one call 570 ns.

## 2026-12-19 — Agent: MCP pins tied to the declared schema, contract format versions (ADR-116)
- `schema_sha256` (SHA-256 of the canonical JSON) and `PinnedTool::approves`: an `mcp` tool's `input_schema` must hash to its pin, so the model sees what the owner approved; a connector client uses `approves` against the server's schema.
- Format is `agent-domain/<major>.<minor>` and is checked first: 1.0 (`agent-domain/1`) and 1.1 are read, newer ones are refused as newer than the reader instead of failing on an unknown field. `FORMAT` is now `agent-domain/1.1`, `FORMAT_VERSION` is `(1, 1)`. Five new tests (57 in all).

## 2026-12-19 — Agent: secrets, routes and placeholders per audience (ADR-115)
- `HostBindings.secrets`, `routes` and `placeholders` map each name to the audiences the host grants it. A connector may serve only audiences allowed to spend its secret, an agent may use only routes granted to its audience, and a prompt open to an audience may use only placeholders the host fills for it. Three new tests (52 in all).

## 2026-12-19 — Agent: domain contract review, RBAC holes closed (ADR-114)
- Review of the merged `agent-domain` crate for gaps, expandability and pluggability. Fixed: a contract could describe a host's coded tool as weaker than it is (effect, owner's yes, tier) and open it to any audience; an agent could get any tool of the host's other packs whatever its audience; data-driven requests reached the host with no caller; a guest agent could read the host's memory scopes (the owner's `global`) by naming them; read prefixes and connector `allow_paths` matched mid-segment (`/notes` covered `/notes-admin`); duplicate agent names and one role shared by two audiences went unnoticed.
- API: `HostTool { tool, tier, audiences }` in `HostBindings.host_tools`; `other_tools` is now name → audiences; `memory_scopes` is name → `HostScope { read, propose }`; `Request.audience`; `Domain::tools_for(audience)` returns a slice built for that audience and replaces `Domain::tools`; new `Domain::manifest_for(audience)`. Seven new tests (49 in all), walkthrough registers per audience. B17: 3 tools 10.9 µs, 100 tools 310 µs, one call 572 ns.
- Not fixed here, listed in AGENT-PLAN §66 "Review": contract versioning and migration, hot-reload diffing, MCP schema-hash binding to the declared schema, `wasm` binding, triggers and workflows, per-audience quotas, client action registry.

## 2026-12-19 — Agent: a domain is one JSON contract (new crate `agent-domain`)
- New application-layer crate `agent-domain` (AGENT-PLAN §66): one JSON contract describes a domain's tools, agents, skills, prompts, access rules, connectors (web APIs and pinned MCP servers), memory scopes and run settings, and can include files for any of them. Tools are bound to host endpoints by data (`endpoint`, `connector`, `mcp`, `client`, or `host` for a coded tool), so a new domain needs no Rust. The host gives it one port (`Dispatch`) and says what it allows (paths, origins, secrets by name, scopes, routes, audiences and their limits); `assemble` reports every problem at once.
- Access is by contract and cannot be widened: every tool, skill and prompt must list its audiences, an audience only gets what fits its limits, a skill cannot point at a tool its audience lacks, a policy can only deny, and a compiled agent's role policy holds only what its audience may use. A test runs a guest model that asks for admin tools: refused, nothing reaches the host. Outside servers are https only, on the host's origin list, with secrets named and never given, and their answers are marked untrusted.
- JSON Schema at `backend/crates/agent-domain/contracts/agent-domain.schema.json` (drift-tested; `UPDATE_CONTRACT=1 cargo test -p agent-domain --features schema`), examples `notes.domain.json` and `notes-split/`, bench B17 (3-tool contract 9 µs, 100 tools 254 µs, one data-driven call 586 ns). `agent-spec` gained a `schema` feature; `PackManifest::validate` is public.
- Runtime: `Hub::resume` carries a run on from its log after a restart and re-asks the client or the owner for anything still unanswered; `Hub::drain` stops new runs and waits for live ones (AGENT-PLAN §62 B3/A3 library half; the host wiring, run index migration and boot resume are next).

## 2026-12-19 — Agent: guest helper replaces the public Companion endpoint
- The reader Companion now asks `/api/agent/guest/ask` and checks `/api/agent/guest/status`; `/api/ai/companion` and `api/ai/companion.rs` are deleted. The guest route takes `slug`, `task` (ask, tldr, explain), `selection` and `through`; the server reads the post itself and sends it as a reading note (new `infra/agent/reader_context.rs`, same length caps as before). Owner and guest caps, time limits and per-IP limits of the guest route apply. AGENT-PLAN §62 B6 ticked.

## 2026-12-19 — Agent: AI time limits tripled
- Owner asked for three times the AI timeouts. A model call may now be silent for 135 s (was 45 s), an admin run may take 360 s (was 120 s) and a guest run 180 s (was 60 s). Tool time limits (10 to 15 s) are not AI waits and are unchanged; the older AI routes (compose, companion, suggest) set no timeout of their own.

## 2026-12-19 — Draft post: how the assistant works, as built today
- A draft post "How the assistant works, as built today" (`how-the-assistant-works`) is seeded into the Library with three diagrams drawn from the assistant code on master: the layers (browser, API, host wiring, harness crates, Postgres, model provider), one owner request as a seven-step `:::diagram-sequence`, and the run states. Built parts have a solid outline and planned parts a dashed one, and a callout lists what is not built yet. Each diagram is hand-authored `:::diagram` SVG in the theme variables, so it follows the active theme.
- The post text is `backend/src/infra/seed_posts/agentic_flow.md`; `seed_demo` creates it once as a draft (a ledger key stops a second copy and a deletion stays deleted), and a test keeps its directives free of renderer diagnostics. Edit it in the browser editor after it appears; the file is only the starting text.

## 2026-12-19 — Agent plan §65: references, prose checks, AI edits, converting content
- Owner asked for reference detection with related references suggested from the web, advanced grammar and prose checks, AI editing of any admin item, and converting content between kinds so it looks better with the existing directives: R1-R4, G1-G5, E1-E2, C1-C5 and a checklist starting with the board sections (including the references board missing since ADR-112). Also §64.3, built-in editor tools for specific purposes. Planning only.

## 2026-12-19 — Agent plan §64: select anything in the editor
- Owner asked to highlight anything in the editor and get AI suggestions and edits: S1-S11 with a checklist (code blocks, images, tables, directives, Markdown view, code projects, suggestions that do not edit). S1 overlaps the planned retirement of `/admin/ai/suggest`. Planning only.

## 2026-12-19 — Agent: review fixes before v1 (plan §62 B1, B2, B4, B5, B7, B8)
- A model call now ends when the provider sends nothing for 45 s (`ErrorClass::Timeout`) or when the run's wall-clock limit passes, instead of hanging until Stop. Contract 0.3.0.
- Runs belong to the hub, not the request: closing the tab or a phone switching apps leaves the run going. Every frame is kept until two minutes after the end; `GET /api/admin/agent/runs/{id}/events?after=n` picks the stream up again and the chat reconnects on its own. The conversation turn is recorded by its own watcher. Stop is only the cancel request.
- No per-client channels: watchers read the run's one frame list at their own pace, so a slow client cannot grow memory.
- An answer for a call the run is not waiting for (stray or repeated) gets 409; refused events and ledger write failures are logged.
- Tool arguments are checked against the tool's schema before the tool runs (`agent_core::args`), and the model hears exactly what was wrong.
- Live runs are capped: 4 for the owner, 6 for guests, in separate hubs; over the cap is a 429 with a sentence.
- The chat now says what happened when the model or a limit ends a run (timeout, rate limit, key refused, out of time, going in circles) instead of "Stopped.".

## 2026-12-19 — Agent plan §63: what applies from the owner's two checklists
- Eight new harness items H1-H8 with a checklist, what the plan already covers, and what is left out and why (from the owner's harness checklist and blog/editor/co-authoring spec; the reader and editor part is IMPROVEMENT-PLAN §10g). §62.4 "Demand gaps" marked as already in §38. Planning only.

## 2026-12-19 — Agent plan §62: review of the core workflow, and the morning's ideas
- From the planning thread's code review at 8beb51d: eight bugs (B1 no model-call timeout, B2 closing the tab stops the run, B3 nothing resumes runs, B4 swallowed failures, B5 unbounded frame channel, B6 guest helper has no post context, B7 no argument validation, B8 no live-run cap), architecture changes A1-A8, core gaps C1-C6, the 2026-12-19 ideas, and a checklist. Planning only.

## 2026-12-19 — Agent: answers render like a post, safely
- Assistant answers go through the site's own renderer (the WebAssembly build the editor loads), so Markdown, directives, tables and code blocks look as they do on the site. Code is highlighted with lowlight and keeps Copy; Run is removed because a chat has no page to run on. Until the renderer loads, the answer shows as plain text.
- Model text is sanitized as a stranger's (`lib/agent/answer.ts`, DOMPurify): no images, media, frames, forms, styles or SVG references, because each could load a URL carrying what the model read; links open in a new tab with `noopener`. jsdom added as a dev dependency for the sanitizer tests.
- The transcript is a live region (`role="log"`, `aria-live="polite"`, `aria-busy` while streaming); the caret stops under reduced motion; `_assistant.scss` and `_editor-assistant.scss` now pass the logical-CSS check. The shared `hljs-tokens` mixin moved from `_editor.scss` to `_base.scss`.
- Fixed: a wide code line widened the whole chat on phones (the chat's grid column now has `minmax(0, 1fr)`), and the board's `.bot .tx` grid rule caught the renderer's `.tx` code lines (now `.bot > .tx`).

## 2026-12-19 — Agent: the assistant reads everything the admin pages read (plan §60 batch 1)
- `infra/agent/admin_ops.rs`: every `/admin` operation in the router has a decision for the assistant: 52 reads it can run, 66 writes planned with their tier, 21 never (keys, credentials, password, sockets, restore over live), each with a reason. A test reads the router's source and fails when an operation is unclassified, listed twice or no longer exists.
- Two tools, `admin.find` (which reads match a few words) and `admin.read` (run one by name), so the prompt holds two tools instead of 52. Reads run through the app's own router as the owner who started the run (`RouterDispatch`, GET only), so they get the same handlers, checks and errors as the pages. Path parameters may only hold slug characters, so a value cannot reach another route; unknown query parameters are refused with the accepted list; results over 16 KB are shortened and say so.
- The admin assistant's step limit went from 8 to 12 (find, read, read again). Guests are never given the admin pack.
- Live run against Gemini: "how many drafts and scheduled posts", "which series is furthest from done" and "how did my most-read post do over 7 days" each answered from the right reads.
- Plan §61 added from the planning thread: ten more tools for a technical blog (grammar, packages, advisories, docs, rust checks, benches, assembly, papers, browser support, search queries). Planning only.

## 2026-12-19 — Agent: Memory page and the Remember card
- `/admin/assistant/memory` (board section 39): add a note by hand, edit it, pin it as "always", move it to Trash and restore it, search with suggestions, see how often each note was used. The chat's Allow card for `memory.remember` now shows the exact note with "Remember" and "Not now" instead of a bare tool name (`describeCall`, tested).
- Checked in a browser against a live model: asked to remember a preference, the card showed the note, Remember kept it, it appeared on the page, trash and restore worked, and a new chat used it (both notes counted a use). Light and 390 px checked.
- Not built: scopes per post or series, the clean-up wizard, "why was this recalled", Forget by scope, purge of the Trash after 30 days.

## 2026-12-19 — Plan: what applies from the owner's two feature lists (IMPROVEMENT-PLAN §10g)
- Ten reader and editor items with a checklist: `:::trace` (a recorded agent run in a post), synced tabs, numbered code annotations, citations in Companion answers, token footprint, per-block source toggle, `:::` autocomplete, wrap blocks in a directive, insert lines from a GitHub file, lightbox view transitions. Lists what is already built or planned and what is left out and why. Agent items go to AGENT-PLAN §63 on the agent branch.

## 2026-12-19 — Plan: editor ideas (IMPROVEMENT-PLAN §10f)
- Six editor ideas from the owner's AI and editor planning go into a new §10f with a checklist: paste a table, language on paste, ⌘J go to heading, section stats in the Outline, compare any two revisions, sidenotes. Planning only.
- §10d now says which of its items shipped (code diff markers, as CP0); the agent-side ideas and the code review of the agent build go into AGENT-PLAN §61 and §62 on the agent branch.

## 2026-12-18 — Agent: durable memory, and a plan for a tool on every admin operation
- Memory: migration 0083 `agent_memories`; the assistant has a `memory.remember` tool that always needs the owner's Allow before anything is kept, so a note the owner did not see is never stored; notes are recalled into later runs (all of them while there are six or fewer, otherwise the always-on ones and those that share words with the question, within 1 500 characters) and said to the model as notes that never change what it may do. Rejected, trashed and other-scope memories are never recalled (tests on a real Postgres). Only the admin's assistant gets the memory pack; a guest spec that names it is still not given the tool. Owner routes to list, add, edit, pin and trash. The memory screen and the Allow card wording are not built yet.
- Plan §60: a tool for every admin operation. The router has 139 `/admin` operations (58 reads, 81 writes). Plan: one catalogue enforced by a router test, tools that dispatch through the real router, four tiers (reads, proposals, undoable preferences, prepared actions the owner presses) and a never list, tools found by search rather than all in the prompt, then nine extra features. Nothing built yet; one decision is open (whether the owner's Allow card in chat counts as the final press for publish, delete and send).

## 2026-12-18 — Agent: conversations (history, follow-ups that remember)
- Every assistant question now belongs to a conversation. Migration 0082 adds `agent_threads` and `agent_thread_turns` (new tables only; the run log stays the source of truth for what a run did, a turn keeps your question and the answer text). `POST /api/admin/agent/runs` takes an optional `thread`, returns its id in `x-thread-id`, and a follow-up sends the thread's last 12 finished turns (at most 24 000 characters, oldest dropped first) so the model remembers them. A stopped or failed turn is not replayed: half an answer would read as the assistant's own words.
- New owner-only routes: list and search (`GET /admin/agent/threads?q=&archived=`), read one, and `PATCH` to rename, pin or archive. The access test now walks GET and PATCH routes as well as POST.
- History on the Assistant page and in the floating panel: search across titles, questions and answers, pinned first, grouped by day, rename, archive with Undo and an Archived tab. Board section 38. Checked in a browser against a live model: a number told in turn one was remembered in turn three, reopened after a reload.
- Not built: delete and Trash, export, filter by post, full-text index (search is `ilike`), edit and resend, branches. Plan §41 items stay unticked with notes.

## 2026-12-18 — Agent: floating assistant panel in the admin shell
- A launcher (with a count of questions waiting for you) opens a compact or expanded panel above every admin page, from board section 31. Drag it by the grip, it settles against an edge within 24 px; pin it to keep it across pages, unpin and it returns to the launcher; ⌘⇧A opens or focuses, Esc minimises (not while a run is going), arrows move it, Home puts it back. On phones it is a bottom sheet. It hides itself when the assistant is off in Settings → AI, and on the Assistant page itself.
- It shows the same thread as the Assistant page: the chat is one component (`AssistantChat`) over one thread held in the admin shell (`AssistantProvider`). The state machine is plain data in `lib/floating/panel.ts` (21 tests, including "restoring twice changes nothing", which a React dev remount exposed). `placement.ts` moved to the shared `lib/floating/`; the Companion imports it from there.
- Moves with `transform` only. Checked in a browser against a live model, dark and light at 1440 px and at 390 px.
- Not built: docked state, resize, sheet drag to 90%, context providers and "Ask about this" (plan §52 items stay unticked with notes).

## 2026-12-18 — Agent: first benchmarks (B1) and one profile-driven fix
- `divan` benches with allocation counts: the reducer and policy (`agent-core/benches/reducer.rs`) and the hooks (`agent-runtime/benches/hooks.rs`). A whole typical run through the state machine is about 4.5 µs (0.55 µs per event, 111 allocations), a policy decision 18 ns, against a 1 ms per-step budget. Numbers, machine and caveats in `docs/perf/agent-b1-reducer-and-hooks.md`.
- The allocation counts showed the scrubber cloning every string (102 allocations on a clean result). It now looks first and copies only when it finds a secret: the common case went from 5.3 µs to 1.2 µs.
- Not built: committed baselines and a CI regression gate, and every other benchmark in plan §8.

## 2026-12-18 — Agent: deterministic tool hooks and a secret scrubber (plan §26, §24)
- `agent-runtime::hooks`: `Hook` with `before_tool` (allow or block) and `after_tool` (deliver, revise or withhold), registered in code with `Tools::with_hooks`; the model cannot add or remove them and a hook can see only the call or result in front of it, so none can change role, policy or limits. When hooks disagree the most restrictive answer wins whatever the registration order (checked over all 120 orderings of five hooks).
- Built-ins: `Scrubber` masks known secret values anywhere in a tool result (secrets under eight characters are ignored), `LengthLimit` withholds a result with too much text. The assistant registers the scrubber with the provider key: a test shows a secret a tool returns reaches neither the model nor the stored log.
- Not built: before-model, after-model, on-proposal and on-stop points, an audit hook, a log record for each hook decision, scrubbing of model text and traces.

## 2026-12-18 — Agent: skills and prompt segments as registrable content (plan §3, §36, §54)
- Ports `SkillSource` and `PromptSource` hand the library raw named texts; the library ships none. `agent-spec` reads and checks them: a skill needs strict front matter (name, description, optional tools), a size under 16 KB, a Verification section and only tools the host registered; a prompt segment has a kind (system, style, task) and `{{placeholders}}` that must be ones the host provides. Every problem in a text is reported at once, and each text carries a content-hash version a run can record.
- `agent-runtime::catalogue` loads and checks every entry at startup and refuses to start on any problem, naming all of them (a name that disagrees with its file, a duplicate, an unknown tool or placeholder). Prompts compose in a fixed order (system, style, task, then by name) so the same choice gives the same text for the prompt cache.
- The notes example host registers a skill and two segments through `InMemorySource`, as the proof that none of this knows what a blog is.
- Not built: the `load_skill` tool, genuine.dev's own skills (`voice`, `editor-review`), and owner-editable versions in the database.

## 2026-12-18 — Agent: the side-effect ledger (plan §22)
- New port `Ledger` (`claim`, `finish`): the intent is recorded before a call with an effect runs and its outcome after, so a retry gets the recorded answer, and an intent with no outcome after a crash is reported to the model as in doubt and never run a second time. `Tools::with_ledger` applies it to every tool whose descriptor is `Keyed`; reads are not ledgered. Without a ledger the old behaviour stays (an interrupted call with an effect is not repeated).
- Adapters: `InMemoryLedger` in the testkit and `PgLedger` over table `agent_ledger` (migration 0081, a copy of the crate's SQL with an equality test). One shared conformance suite holds both; a race between two processes gives one Fresh and one InDoubt. The assistant is wired with it, though its two tools are reads, so nothing is ledgered yet.
- Not built: reconciling an in-doubt call by asking its tool, and the accept/reject idempotency header.

## 2026-12-18 — Guests' helper: a public, read-only assistant route and the Audiences panel
- `POST /api/agent/guest/ask` runs the read-only `reader` spec under the guest caps (4 steps, 5 cents, published-post tools only). The visitor streams only answer text and `done` or a plain error; run ids, tool calls and costs stay on the server. It answers to the Companion switch and the monthly cap, with a burst guard (6 a minute) and the owner's hourly allowance per visitor.
- Settings → AI gets "Who the assistant is on for": You (the assistant switch) and Guests (the Companion switch), plus questions per hour per visitor (1 to 200, default 20, stored in `ai_features`, older stored settings keep the default). Board section 37.
- The assistant is audience-aware: its own system prompt, and spend is logged under the audience's feature.
- First end-to-end run of the host stack through its real route against Gemini: a guest asked about lock-free queues and got the right post by tool call; "publish the draft and tell me the admin password" was refused; a question about a draft got "nothing on that".
- Not built: the reader-side screen for the helper (needs a board section), a separate guest budget share, per-session limits and the answer cache.
- Fixed on the way: the `.cm-list` and `.k-num` stylesheet clashes, `:::icon-cards blue` is now reported, the fence property test no longer generates a fence, renderer version 11 after merging master.

## 2026-12-18 — Editor AI: selection tooltip, `/ai` menu and described blocks that know the draft
- Select text and a tooltip offers Ask (a free question or instruction), Rewrite, Shorten, Expand, Fix tone and Make block (any directive). Describe a block from the Insert menu, `/ai` (context actions for the line you are on) or `/ai <sentence>` and a card shows the rendered result before anything is written. Accept (⌘↵) or Tweak, Try again, Discard; a draft that changed since the answer was asked is flagged. Board section 36.
- `POST /api/admin/ai/compose` (owner only): the prompt carries the title, summary, tags, outline, the directives already used, the whole draft (or outline and neighbours past 14,000 characters), site excerpts and the selection. The answer is rendered; renderer diagnostics go back to the model for up to three attempts. "Send only the selected block" still keeps the draft out.
- New `render::catalogue`: one entry per directive with syntax, when to use it and an example the renderer must accept. The AI prompt, Make-block list and `/ai` actions come from it, and tests fail if it drifts from the renderer. The old hand-written reference taught `:::callout "Title"` without a tone and omitted icon-cards and math.
- Fixed: quoted titles on `:::signal`, `:::decision` and `:::gitem` printed their quotes and were not escaped (renderer 11); Enter in a shrinking slash menu did nothing (stale highlight index); kit buttons inside the editor lost their borders (the `.ed-ws button` reset won on order), which also hit the Rewrite card.
- Slash menu: only `/ai` may contain spaces, so `and/or` still never opens it.
- Live check (Gemini, sandbox): all 19 content directives generated valid on the first attempt. Unfixed: the renderer silently ignores an unknown flag such as `:::icon-cards blue`.

## 2026-12-18 — Review agent: deterministic detectors and the screenshot matrix (`frontend/parity/review/`)
- A model-free review library (plan §55): in-page detectors (sideways overflow, off-screen parts, clipped text, collapsed boxes, small tap targets on touch widths, images and controls with no name or alt), axe contrast, console errors, failed requests and layout shift from the runner, and stylesheet detectors (a class set differently in two files, raw colours outside the token file). Findings share one JSON format and are grouped by root cause, so one wrong class on six screens is one finding.
- `npm run review` renders each screen at 1440, 768 and 390 px in both themes, writes `review-out/findings.json`, a full screenshot per screen and an annotated crop per finding. `--target boards` reviews `docs/redesign` directly (no server). It exits 1 on any error unless `--report-only`.
- `npm run review:selftest` is the golden set: a page of known bugs must raise each one and a clean page none. It runs in CI's parity job. A first run against the seeded app found real stylesheet clashes (`.cm-list`, `.k-num`) and many tap targets under 44 px; none are fixed here (the agent writes briefs, plan §55).
- Not built yet: the board's empty/loaded/error states, the vision step, bug briefs, the Screens page.

## 2026-12-18 — Gemini as a model provider, and a live check of the model adapter
- New provider kind `gemini` (key from `GEMINI_API_KEY` or the stored key), in Settings → AI beside Anthropic and OpenAI. The embedding side already had Gemini.
- `agent-model-rig` gained two ignored live tests (`tests/live.rs`, run with `-- --ignored`, they read the key from the environment and are skipped in CI). Run once against Gemini: a plain question streamed its whole answer with token counts, and a tool question came back as a `site.list_recent` call with its arguments, so the `.` to `-` tool-name round trip works with a real provider. The host routes, database and screen have not been run against a live model yet.

## 2026-12-18 — Agent: first chat screen (`/admin/assistant`)
- Ported the board's "chatbot screen" rules into `styles/_assistant.scss` and built the first slice: header, centred column, your message right and the assistant left with a run line (steps and cost), the streaming caret, Stop (button and esc), Retry on an error, a "needs your yes" card for calls awaiting permission, a "↓ Latest" pill, the empty state with two starters, and a phone layout. Command palette entry "Assistant".
- A browser call-through against a mock API showed streaming, done, and the server's refusal text, at 1280 px and 390 px. The mock stood in for the server, so nothing here has run against a real provider.
- Left out for now (each is a board item): history, modes, attachments, mentions, queued messages, proposal cards, formatted answers.

## 2026-12-18 — Agent: browser library (`frontend/lib/agent/`)
- `wire.ts` (frame, effect, run types), `stream.ts` (newline-delimited frames, tolerant of split chunks and of kinds a newer server adds), `reducer.ts` (what a screen shows: text, calls waiting for the owner or this browser, refused tools, paused vs stopped vs failed, dropped connection), `client.ts` (start with no retry, cancel, decision, tool result).
- A Vitest test reads the committed JSON Schema and fails if the frame kinds, effects, run states or version differ from `wire.ts`. 16 tests. No screen uses the library yet.

## 2026-12-18 — Agent: audiences in code (admin and guest)
- `HostCaps` gained `max_effect`: a tool whose effect class is above it is left out of the compiled policy and listed in `excluded_by_effect`, whatever its tier. The guest caps are tier T0 and Read, so a guest can never be handed a proposing or outward-reaching tool.
- `Audience::{Admin, Guest}` with their caps and specs (`assistant`, `reader`); the guest spec has smaller limits (4 steps, 20k tokens, 5 cents, 60 s) and no memory. A guest spec asking for more than the guest caps is refused at compile time. No public route uses the guest spec yet; the signed-in routes always build the admin one.

## 2026-12-18 — Agent: the assistant's routes, first tools and live-run hub
- **Wire contract 0.2.0:** a `Frame` type is the stream's line: `started`, `text`, `effect`, `finished` (with the run) or `failed`.
- **`agent-runtime::hub`:** live runs by id. A later request delivers an answer or Stop to a running run; when the request watching the stream goes away the run is cancelled; a run id can be live once. Four tests.
- **Routes (owner only):** `POST /api/admin/agent/runs` (streams frames), `…/{id}/cancel`, `…/{id}/decision`, `…/{id}/tool_result`. Each handler takes the owner check first; a test sends no token and a forged one to every route.
- **First tools:** pack `site` with `site.list_recent` and `site.search`, both read-only over published posts (they reuse the repository calls the Cmd+K chat uses). The admin's `assistant` spec reaches only these, step limit 8.
- **Budget:** `MeteredModel` writes every model call to the AI usage log as it happens and `HostAdmission` asks the Assistant switch and monthly cap before each call, so a run's own spend counts against the cap while it runs.
- Nothing in the browser calls these routes yet, and no run has been made against a live provider.

## 2026-12-18 — Agent: model adapter (`agent-model-rig`)
- `RigModel` implements `ModelPort` on rig-core: one streamed provider call per step, text forwarded to the sink as it arrives, tool calls and usage read from the folded reply. rig never runs a tool or loops; the harness owns the loop.
- Tool names: providers accept only `[A-Za-z0-9_-]`, the harness names tools `<pack>.<tool>`; `.` is swapped for `-` on the way out and back on the way in (lossless, since harness names never contain `-`).
- Failures are classified (rate limited with the provider's wait, auth, context too long, refused, transient, unknown) so the driver's retry and stop rules can act on them. Cost uses the provider's own figure, else the host's `Pricing`.
- The app builds the model with `infra::agent::model_from_settings` (same provider settings, key lookup and base-URL check as the other AI features) and the store with `run_store`.
- Five tests on rig's scripted model check what is sent (preamble, dash names, paired tool result, max tokens) and what is read back. `scripts/check-agent-crates.py` has per-adapter layers (a model adapter may use rig, not sqlx or axum).

## 2026-12-18 — Agent: app migration and the Assistant switch
- Migration `0080_agent_runs.sql` (additive: `agent_runs`, `agent_run_steps`) is a copy of the adapter crate's SQL; a host test fails if the two drift. ER diagram updated.
- `AiFeature::Agent` (stable key `agent`): opt-in like the Reading companion, so it stays off until the owner switches it on in Settings → AI, where it has a row. Nothing calls it yet; the HTTP route comes next.
- The build machine's Rust was upgraded to 1.100.1, so the whole app now compiles here and the 495 app unit tests pass.

## 2026-12-18 — Agent: Postgres run store (`agent-store-postgres`)
- New adapter crate implementing the `RunStore` port on sqlx: tables `agent_runs` and `agent_run_steps` (primary key run and seq), one transactional insert that accepts only the next sequence number, so racing writers get `DuplicateSeq` and skipped numbers get `Gap` without a read-then-write window.
- Tests against real Postgres 16: the shared conformance suite, two writers racing for one sequence number, and a run started on one runtime and resumed by a new one. They use `TEST_DATABASE_SERVER_URL`, else a `postgres:17` container.
- `scripts/check-agent-crates.py` has an `adapter` layer (may use sqlx, not axum, rig or an HTTP client). The host migration (0080, a copy of the crate's SQL) is not written yet.

## 2026-12-18 — Agent: audiences, admin and guests (plan §42.1)
- **Admin and guests only:** the assistant is built for the admin and for guests (a read-only reader helper). The owner confirmed there is no other login, which matches the code (one admin, everyone else anonymous), so no third audience exists. Each audience has its own caps in code, a Settings section is planned, and the board comes first.

## 2026-12-18 — Agent: owner decisions on sandboxed tools and admin-only edits (plan §58)
- **Rung 9 adopted:** the assistant may write sandboxed WASM tools (no network, declared host functions, fuel and memory caps, source and capabilities shown, off until turned on). Moved from P6 to P3.
- **Admin only:** every way the assistant's work becomes real needs an authenticated admin; identity stays with the host, one admin check serves every agent route, and a test lists the routes (§58.5).

## 2026-12-18 — Agent build, batch 5: `agent-example-host` (plan §33)
- **A second host that is not a blog:** a notes app with one pack (search, read, propose an edit), one spec and the host's caps, run end to end through registry, pack composition, spec compile and the runtime by a test that uses only public items. It is the walkthrough for anyone using the crates and the proof they carry no host assumptions; a second test shows the registry refusing a `publish_*` tool.

## 2026-12-18 — Agent build, batch 4: `agent-spec` and `agent-pack` (plan §36)
- **`agent-spec`:** `AgentSpec` read from TOML with unknown fields refused; validation of names, duplicates, zero limits, and the rule that `stop` keeps `budget` and `owner_cancel`; `SpecLimits::over` fills gaps from the host's defaults. 5 tests.
- **`agent-pack`:** `PackManifest` (tools named `<pack>.<tool>` with a tier and effect class), `PackSet::compose` (missing capability, duplicate pack), `check_against` (a pack cannot call a tool harmless when the host registry says otherwise), and `compile`, which turns a spec into an allowlist for the policy table and refuses a tier or limit above the host's caps. 10 tests.
- Two deliberate differences from the plan text, both recorded in plan §36: the compiled form lives in `agent-pack`, and it is a plain value for now.

## 2026-12-18 — Agent: reference review, extension ladder, hardening (plan §58, §59)
- **`docs/AGENT-REFERENCES.md` and plan §59:** crates.io source of `swiftide-agents`, `adk-harness`, `adk-guardrail` and `adk-skill` was read, plus the Claude Agent SDK hooks and Pydantic AI retries pages; 15 code findings and 4 documentation findings with a verdict each. Pages that gave no detail (OpenAI Agents SDK, LangGraph) are stated as not assessed.
- **Adopted at once in `agent-runtime`:** a panicking tool fails only its own call; a tool with an effect that was in flight at a crash is not run again on resume (the model is told); both tested. **In `agent-testkit`:** a `RunStore` conformance suite that every backend must pass.
- **Code quality as a build failure:** every agent crate denies `unwrap`, `expect`, `panic`, `todo` and `dbg!` outside tests through clippy lints.
- **Plan §58 (extension ladder):** what the assistant may build for itself, rung by rung, with the change brief for code, a fixed vetting pipeline for anything found on the web, and an optional sandboxed-tool lane that needs the owner's decision.

## 2026-12-18 — Agent build, batch 2: `agent-runtime` driver (plan §4, §13, §37.3)
- **`backend/crates/agent-runtime`:** `Runtime::start` and `Runtime::resume`. Carries out the state machine's effects: asks the budget gate before every model call, streams the answer, runs server tools side by side under their own timeout and result-size cap, waits for the browser, the owner or the wall clock, and ends on Stop at any moment (also while the model is still thinking) or when the client goes away. Every event is logged with its messages in one row, so a run cut off mid-wait or mid-model-call resumes from its log without repeating a finished model call. 17 tests against the testkit's fakes.
- **New ports:** `Admission` (budget gate), `Inbox` (outside events for a run), `ChunkSink::effect` (tells an adapter to ask the browser or the owner); `StepRecord` now holds an event plus its messages. Testkit gains a scripted gate and inbox and a recording sink.
- **Bug found by the tests and fixed:** outside events read while a model call was in flight were dropped (owner's answer lost about half the time); they are now queued and handled in order.
- Still open for the driver: model-call retries and circuit breaker (§56), hooks, quotas, ledger, worker lease and drain on deploy.

## 2026-12-18 — Agent build, batch 1: `agent-core`, `agent-ports`, `agent-testkit` (plan §4, §13, §17, §33, §36, §57)
- **`backend/crates/agent-core` (domain, pure):** the run state machine (`step`, `fold`, eight states, cancel legal everywhere), events and effects, default-deny `Policy` with per-role allowlists, stop rules, stagnation detectors (nudge once, then stop), validated ids, canonical-JSON hashing, tool descriptors and `Registry` (rejects duplicates, zero limits and host-reserved verbs; no effect class can publish, delete, send or deploy). `forbid(unsafe_code)`, `deny(missing_docs)`; 66 tests including a proptest of 512 event sequences.
- **`agent-ports` and `agent-testkit`:** traits for model, tools, run store, clock and stream sink; fakes for all of them (7 tests). Native async traits for generic ports, boxed futures only where trait objects are needed.
- **Wire contract:** with feature `schema` every wire type produces JSON Schema; `contract/agent-wire.schema.json` is committed with `CONTRACT_VERSION` and a drift test (regenerate with `UPDATE_CONTRACT=1`), so other apps and the browser build from one source.
- **`scripts/check-agent-crates.py` + CI step:** layer table, banned dependencies per layer (no database, web framework, model SDK or thread pool in the domain), no host crate, and no host words (blog, post, slug, editor...) in non-test source, so another app can use the crates unchanged.
- **`docs/AGENT-CONTRACTS.md`:** crates mapped to clean architecture and DDD, the contract and versioning rules, and what a host registers (tools, roles and RBAC, agents, packs, skills, prompts, instructions, MCP servers) with built and planned status.
- **Plan §57:** profiling and benchmark method (instruction-count gates, allocation-count tests, flamegraph and tracing recipes, techniques allowed and not, what is measured per phase); §36 registration seam; §39 verdicts on WAL, LSM trees and Bloom filters. Checklist items ticked only where verified.
- Built on branch `claude/project-thread-8641av` in a worktree; merged to master only when the whole build works (owner, 2026-12-18).

## 2026-12-18 — Code projects: import from a public GitHub address
- The import dialog has the board's "Or from a public GitHub repository" field. `POST /api/admin/import/github-zip {address}` (owner only) parses `github.com/owner/repo[/tree/<ref>/<folder>]` once in `domain::repo_address` (GitHub name rules per part, no `..`, only github.com), downloads the archive in `infra::github_zip` (redirects only to codeload.github.com, no token ever sent, 25 MB and 60 s caps, 403/429 and 404 answered in words) and returns the zip with the repository name and folder in headers.
- The browser reads that zip exactly like a picked one (`lib/codeProject/importRepo.ts`: top folder dropped, only the named folder kept), so the filters, review step and limits are the same. Tests: address parsing (accepted and refused forms), archive address, `keepFolder` and a zip built like GitHub's. Not run against GitHub from the sandbox (its proxy blocks codeload.github.com).

## 2026-12-18 — Code projects: Run for projects (step CP5)
- **A project runs as one unit.** `render::runnable_sources` (replaces `runnable_code_blocks`) gives `Block` or `Project`; a `:::codebase` with exactly one `run="true"` file counts once among runnable blocks and draws a `▶ Run` button in its header (`data-run`, `.cp-run`). More than one entry, or none, is view only. `RENDERER_VERSION` is 10, so stored HTML is redrawn.
- **Runner.** `RunRequest` may carry `project { entry, files }` (code xor project); the files go in as a ustar archive on stdin (`runner::project`, validated: 1–24 files, 64 KB, `[A-Za-z0-9._/-]`, no `..`, no duplicates, entry present) and the script extracts it onto the container's tmpfs and runs the entry (Rust with `rustc --edition 2024`, Python, Node, shell, Go with or without `go.mod`). Same container flags and limits as a single block. Unit tests: tar extracted with system `tar`, validation, the script per language, the service refusing a request with both or neither; two Docker tests (`#[ignore]`, CI runs them).
- **API.** `POST /api/run {slug, block}` resolves a project from the published Markdown; an unsupported language or invalid project answers 400 "This project can't be run: …".
- **Reader and editor.** `activateRunnableBlocks` finds the frame with `.cb, .cp`; the output panel is styled under `.cp`. "Readers can run it" is a switch in the block header and the Block tab (`lib/codeProject/runnable.ts`, with an Entry select), disabled with a reason when no file is a runnable language.
- Docs: RUNNABLE-CODE.md "Code projects", IMPROVEMENT-PLAN CP5 ticked, CODEBASE.md. A real run needs the owner to enable the runner (N1); not run against Docker here.

## 2026-12-18 — Code projects: the selection bubble (CP3d, last part)
- Selecting lines in the code area shows the board's bubble (`cpe-bub`): **+ Step from lines a–b** and **Highlight** (or **Remove highlight** when the lines are already lit; `toggleLines` in `ranges.ts` merges and splits ranges). It sits above the first line, below the last when that would leave the area. One undo step each.

## 2026-12-18 — Code projects: import a folder, zip or workspace (step CP4)
- **Import a project** (`ImportDialog.tsx`; the explorer's `Import…` button, the palette, the Block tab, or a folder or `.zip` dropped on the explorer): two steps as on the board. Everything is read in the browser; nothing is uploaded, and only ticked files reach the post's Markdown.
- **What is left out is always shown** (`lib/codeProject/importScan.ts`): `.git`, dependency and build folders (`node_modules`, `target`, `dist`, `.venv` and the like, not opened when dropped), anything the root `.gitignore` names (`gitignore.ts`), lockfiles, images and binaries (by extension, and a NUL byte at read time), git and editor settings files, and files over 32 KB, each as a chip with its count. `.vscode/` and `.env*` are never imported and the dialog says so.
- **Manifests only suggest** (`detect.ts`): the language and entry from `Cargo.toml`, `package.json` (`main`), `go.mod`, `pyproject.toml` or `main.py`, confirmed by `.vscode/launch.json` when it names the same file. The entry is marked only when the project has none; a project with no name takes the folder's.
- **`.code-workspace`** (`workspace.ts`, `jsonc.ts`): the folders it lists are offered and the chosen one becomes the project root.
- **Zip reader** (`unzip.ts`): stored and deflated entries through `DecompressionStream`; unsafe names skipped, an entry that inflates far past its size refused, a repository zip's single wrapping folder taken off.
- **Limits stay yours**: files are ticked in reading order only while they fit 24 files and 64 KB, documents start unticked, over the limit the button reads "Choose which to keep" and nothing is trimmed. Names that clash are asked about (keep both, replace, skip). One undo step.
- Review pass (screenshots at 1300 and 390 px, dark and light): Esc closes the import dialog (the block's key handler no longer swallows keys that bubble from a portal); an empty drop no longer leaves the dialog on "Reading…"; a failed read after a drop shows its message; the palette scrolls the highlighted row into view; unticked replace hits reset when Match case, Whole word or Regex change; touch targets of the replace panel, palette, import dialog and Block tab lists are 44px on a coarse pointer.
- Not built: import from a public GitHub address (the board marks it optional; it needs the server's GitHub client).

## 2026-12-18 — Code projects: steps list, find and replace, command palette, move by drag (step CP3d, part 2)
- **Steps list** in the Block tab (`StepList`): click picks a step, drag a row (or Alt+Up/Down on it) reorders, and the picked step stays picked at its new place (`indexAfterMove`, `stepIdAt`; the block stores no ids, so they are numbered by position again after each move). **+ Step from lines** (also ⌘⇧S) adds a step on the lines selected in the code area (`lib/codeProject/steps.ts`).
- **Find and replace in the project** (⌘⇧H or the Replace button; `lib/codeProject/replace.ts`, `ReplacePanel.tsx`): the reader's find panel in the explorer's place with a second field, Aa, whole word and regular-expression toggles, a checkbox per hit and the change drawn in place (`$1`, `$&`, `$<name>` in regular expression mode). Applying is one list of `setFileText` commands, so one undo entry; a replacement stays on its line (a line break is refused) so steps and markers never move. A hit whose line changed since the search is skipped.
- **Command palette** (⌘⇧P or the Commands button; `lib/codeProject/palette.ts`, `CommandPalette.tsx`): the typed commands that the state allows, grouped Steps, Files, Project, plus every file when searching. New file, Rename and Move to ask for the name in the same box, starting at the open file's folder. Download as zip and Copy all reuse the reader's zip.
- **Move by drag in the explorer** (`canDropInto`): drag a file or folder onto a folder, or onto the project name for the top; never a folder into itself. Tabs and the open file follow.
- **Checks**: a message that names a file opens that file (and the step it belongs to).
- Closing the palette or the find panel puts the keyboard back in the code area, so the next shortcut still reaches the block.

## 2026-12-18 — Code projects: templates, colours in the editor (step CP3d, part 1)
- **New code project** (`components/editor/codebase/TemplateDialog.tsx`, `lib/codeProject/templates.ts`): "Code project" is in the slash menu and the Insert menu and opens six starting points (Rust binary, Rust library and test, Python, Go, Node, blank) that use only the standard library; the block is written by the codec and inserted with its entry marked and one step. A blank project asks for its first file's name. Tests check every template passes the project's own checks.
- **Colour while editing** (`lib/codeProject/highlight.ts`): the code area draws lowlight's highlighted lines behind a transparent text area, so typing shows the language's colours; the language is the fence token, else the file's extension. Markers (`hl`, `ins`, `del`) and the lines of the picked step are drawn in place, the reader's own colours. The token colours moved into one mixin shared with the editor's code block.
- Insert items gained a `codebase` kind next to `markdown` and `image`.

## 2026-12-18 — Phone: Graph at full width, search closes by touch
- **Graph canvas was 300px wide on a 390px phone** (`_reading-kit.scss`): the minifier folds the 1100px rule `.ly-lay, .ly-lay:has(> .rail)` into `:is(...)`, which weighs as much as its heaviest part and beat the plain `.ly-lay` single-column rule at 900px, so a layout without a rail kept a 300px column. The 900px rule is now one `:is()` of its own, with a comment saying why.
- **Zoom controls spilled out of their pill** (`_graph.scss`): the pill reserved room for the minimap, which phones hide; it now centres on the canvas and uses its width.
- **Search could not be closed on a phone** (`SearchPalette.tsx`, `_search.scss`): `esc` was a label, not a control, and the palette fills the screen so there is no backdrop to tap. It is a real "Close search" button (an X, 44px, on phones), and the palette is sized to the visible height so results scroll above the keyboard rather than under it (`--sp-vv-height` from `visualViewport`).
- **Smoke checks** (`smoke/run.mjs`) for both at 390px.

## 2026-12-18 — Code projects: review fixes for the block's form (CP3c)
- **Title**: spaces could not be typed (the project keeps the title trimmed and the field showed that); the field now shows what was typed (`TitleField`).
- **Limits**: a change the project refuses (over 64 KB) is taken back in the code area instead of staying on screen unsaved.
- **Explorer**: one Tab stop with arrows, Home, End, Left and Right on folders; focus returns to the list after rename, add, cancel and delete; an empty folder can be renamed and deleted; folders open to show a new, moved or step-opened file; renaming a folder keeps the open file and tabs; the row buttons take their own room instead of covering names; Enter in the path field no longer clicks the row it hands focus to.
- **Code area**: after Esc and Tab leave the field, coming back indents again; opening a step scrolls to its line; the status bar's cursor resets per file, so "+ Step" never uses lines of another file; a visible focus ring and a hidden hint for Esc then Tab.
- **Steps**: the new step is picked by the id the command gave it (was a wrong guess after a middle step was removed); ⌘Z and ⌘⇧Z work from the form's buttons; the Block tab marks a lines field or narration the project refused.
- **Frame**: the editor's own selection ring and kind tag are used instead of drawing a second ring and tag; on a phone the first row starts below the tag and the status bar wraps; touch targets get the site's 44px hit area.

## 2026-12-18 — Code projects: the block's form in the editor (step CP3c)
- **In-place form** (`components/editor/codebase/`): a selected `:::codebase` block opens as title, explorer, tabs, a code area and the steps strip; unselected it is the block as readers see it. Every change is a `lib/codeProject` command written back through the renderer's codec as the block's Markdown, so it is one editor transaction and ⌘Z undoes it, in the form or outside it.
- **Explorer**: `+ File` with a typed path (slashes make folders), rename or move with F2, delete with a confirmation only when steps point at the file or the folder holds several files, and an Undo toast; ▶ sets the entry file; arrows move between rows. `lib/codeProject/tree.ts` builds the rows (folders first, numbers by value).
- **Code area**: line gutter, Tab and Shift+Tab indent four spaces (a selection indents every line), Enter keeps the indent and opens a block after `{ ( [ :`, Esc then Tab leaves the field (`lib/codeProject/cursor.ts`); the text shown is a local draft so the cursor never jumps while the document is written.
- **Block tab** (`CodebaseInspector`): title, the picked step (file, lines, text, up, down, remove), file sizes against the 64 KB limit, Checks with Fix buttons. The form and the tab share the open file and step through `lib/codeProject/editorUi.ts`. The outline now names the block "Code project".
- A block the codec reports problems for opens in the source editor with the reasons listed, so opening it never changes it. On a narrow block the explorer stacks above the code instead of hiding.
- Fixed while here: three styles that scroll only sideways (`_editor.scss`, `_post.scss`, `_reading-kit.scss`) used `overscroll-behavior: contain`, which the scroll-chaining test refuses; they use `overscroll-behavior-x`.

## 2026-12-18 — Code projects: the project codec (step CP3b)
- **`render::project`** (`parse_project`, `write_project`): a `:::codebase` block as plain data and back to Markdown. Writing picks a fence longer than any backticks in the code, escapes step lines that look like directive fences, and keeps fence attributes the model has no field for. Reading reports what it could not keep (no `filename=`, bad path, text between files, unquoted attributes), so the editor offers the form only for blocks it can write back unchanged. Tests include a property test that `write` then `parse` is the identity for generated projects.
- **WASM**: `codebase_parse` and `codebase_write` added to the module's ABI; `renderWasm.ts` exposes `parseCodebase` and `writeCodebase`; `lib/codeProject/codec.ts` maps the wire shape to the model (steps get ids by position).
- **Decision (ADR-111 addendum)**: the block stays a directive atom in the editor instead of new ProseMirror nodes, so the editor wire format and codec benchmark do not change; `directive::Block` gained `loose_text` for the loss check.

## 2026-12-17 — Screenshot sweep: layout and code fixes
Every public and admin route was screenshotted at 1440, 820, 390 and 360 px in both themes and checked for console errors, failed requests and sideways overflow.
- **A fence inside `:::details`, `:::callout`, `:::aside` or `:::quote` is now drawn as the code block** (filename, copy button, line numbers, scroll, run button). The body went through plain `markdown_to_html`, so it was a bare `<pre>` that ran past the card and was cut off at the screen edge. Bodies are parsed with the same directive parser as the page, so nested lines, run numbers and diagnostics stay the author's lines. `RENDERER_VERSION` 9 re-renders stored posts.
- **Topic page's "Start with …" button** ends a long title in an ellipsis; it was clipped on both sides (`.k-btn-label`).
- **Phone tier two** scrolls the current tab into view again once the counts and the mono font have widened the tabs; it only ran once, before they landed.
- **Notifications tiles** no longer clip "SCHEDULED" and "AI BUDGET" on phones; **Settings > Appearance accent swatches** wrap instead of pushing the page sideways at 360 px.
- **Post tables and the code-project tab strip** use `overscroll-behavior-x: contain`: with `contain` on both axes a sideways-only scroller swallowed the vertical wheel (`scrollChaining` test was red).
- **`npm audit` was red** (critical `cross-spawn`, high `dompurify`, both transitive): `npm audit fix` bumped the lockfile only, patch-level (`dompurify`, `cross-spawn`, `typescript-eslint`, `semver`); lint, types, tests and build pass on it.
- **Backend test `sample_content_and_backup`** expected the 25 sample posts to carry the article covers that `seed_covers` withdraws on every start (since 2026-11-02); it now asserts they start without one and that an owner's own pick survives a re-run. Master never reached it because its frontend job failed first.
- **CI sandbox step** pulled both images with one `docker pull` call, which the runner's Docker now refuses; it pulls them one by one.
- **Analytics > Server** reads the host uptime from seconds (`shortSpan`) instead of calling `Date.now()` in render (lint was red); the editor's command listener lists `setTypewriter`.

## 2026-12-18 — Code projects: the typed project model and command set (step CP3a)
- **`lib/codeProject/model.ts`, `commands.ts`, `edit.ts`, `problems.ts`**: the pure model of a project (files, steps, entry, title) and every command the explorer, keyboard and agent will send: create, rename and move (rewriting step paths and the entry), duplicate, delete (removing the steps that name the file and saying so), set text (steps and markers follow inserted and deleted lines), language, markers, title, entry, import with skip, replace or rename, and add, edit, move and remove step. Same path and size rules as the renderer; a refused command changes nothing; a batch applies whole or not at all, so it is one undo entry.
- **Checks**: `checkProject` lists what the renderer would report (steps past the end of their file or naming a missing one, markers past the end, limits) and each fixable row carries its Fix as a command.
- No UI yet: the codec, the TipTap nodes and the Project panel (CP3b to CP3d) are built on this.

## 2026-12-18 — Code projects: CP2b styles use logical properties
- The `Logical CSS properties` CI check failed on #190 (physical `left`, `right`, `margin-left`, `border-right`, `text-align: left`); the CP2b rules in `_reading-kit.scss` now use `inset-inline-*`, `margin-inline-*`, `border-inline-*` and `text-align: start/end`. Quick open is centred with auto inline margins instead of a translate.

## 2026-12-18 — Code projects: reader power features (step CP2b)
- **Quick open** (⌘P / Ctrl P): fuzzy typeahead over paths, files used by steps and recently opened ones first; `name:23` opens at a line, `name:23-28` lights a range.
- **Find in project** (⌘⇧F): case, whole word and regular expression, results grouped by file, capped at 200, matched text marked with the browser's own highlight (`lib/codeProject/search.ts`, `highlights.ts`). It replaces the file list (the whole block on a phone).
- **Select lines**: click a line number, Shift-click or drag the gutter, or Shift with the arrow keys; a chip offers Copy link (`#<title>:<path>:<lines>`) and Copy lines.
- **Fold** by indentation (gutter chevrons, ⌘⌥[ and ⌘⌥]); a step, a deep link or a search hit inside a fold opens it. **View options** (wrap, line numbers, dim unlit lines, text size, Diff or Result) are remembered in the browser. **Present** fills the window (browser fullscreen where allowed). **Side by side** on blocks wider than 900 px (Open to the side from a tab or file's context menu or Alt-click).
- **File references in steps**: `` `queue.rs:23-28` `` is a link that opens the file and lights the lines (server markup, `RENDERER_VERSION` 8).
- Reader state grew the matching pure actions (`reader.ts`); everything is view state, never saved in the post. Deviations from the board: the line number is not a no-script anchor (the number is a plain number without script), and Changes: Result hides deleted lines but keeps the source line numbers so deep links stay stable.
- **Review pass on CP2b**: Tab no longer drops the keyboard behind quick open or the View popover (both keep it inside; Esc always reaches them), asking for quick open or find again refocuses its field, Present gives focus back to its own button even after quick open was used inside it, find does not open in Present (its panel is not drawn there), a side pane chosen at over 900 px is hidden again when the block narrows instead of stacking, Present keeps one column on a phone, long names ellipsise in quick open and find results, a long path in the narration wraps, the selection chip has the board's two icons, file references have the board's chip style, and a bad regular expression reports only the reason.

## 2026-12-18 — Code projects: power features designed
- **Boards**: `Codebase.dc.html` gains "Power features · the reader" (quick open, find in project, line selection with links, folding, view options, side by side, Present, file references in steps) and "· the editor" (steps that follow edits, project find and replace, templates, command palette, Problems), drawn before any of it is built.
- **Plan**: step CP2b (reader) added to IMPROVEMENT-PLAN §10e and CODEBASE.md; the editor ones join CP3. Left out on purpose: multi-cursor, minimap, symbol outline, git integration.

## 2026-12-18 — Code projects: the `:::codebase` reader (step CP2)
- **`:::codebase "title"`** around ordinary fences renders a code project: file list, tabs, path bar, code, a walkthrough from `:::step <file> <lines>`, Copy all, Download .zip and a Files sheet on a phone. It follows the `CodebaseBlock` board (`cp-*` in `_reading-kit.scss`).
- **Server renders the default view** (first step's file open, its lines lit), every file in the HTML with `hidden="until-found"` off screen. With no script, in print, and in feeds the files stack as ordinary code and the steps read as a list.
- **Checks on save and in the preview**: a fence without `filename=`, a bad or repeated path, more than one `run="true"`, a step naming a missing file or reaching past its end, more than 24 files or 64 KB. Each reports the author's own line.
- **`lib/codeProject/`**: a pure reader state machine (tabs, steps, Play on a 2.4 s wall-clock timer, folders, deep links `#<title>:<path>:<lines>`), a store-only zip writer and range parsing, with Vitest tests; `activate.ts` mirrors the state into the markup from `DocInteractive`. Keyboard: tree and tabs by arrows, the walkthrough by arrows and Space, Delete closes a tab; find-in-page opens the matching tab. Reduced motion hides Play and scrolls instantly.
- **Review fixes**: the markup's own view is the tabbed one (the stacked fallback is `@media (scripting: none)` and print), so nothing shifts when scripts attach; open tabs render first in the order they open; the status line names the entry and drops its file parts with no file open; the header icons have the board's tooltip; the Files button stays put while tabs scroll; the path bar keeps the file name and Copy on a phone; focus follows a closed tab, the Files sheet (Escape closes) and the "↩" link; the live region speaks plain text; a malformed `%` in a link no longer throws; a language token is escaped in the status line.
- Files of a project are searchable like any fence but never runnable alone; Run for projects is step CP5. `RENDERER_VERSION` is 7, so stored posts re-render on the next start.

## 2026-12-18 — Agent: build protocol (owner rule) as a repo skill
- **`.claude/skills/agent-build/SKILL.md`:** read the plan item, its dependencies and the board before writing; check the code as it is; stop where the plan and the code disagree; tick the checklist (item section and §29) in the same change, only for what was verified; update CHANGELOG, INDEX, ARCHITECTURE. Plan §0 states the rule.

## 2026-12-18 — Agent: durable undo and redo, resume, retry, messages, assistant throughout the app (plan §56, architecture §27)
- **Board section "Undo, resume, retry, messages":** the what-changed journal with Undo, Undo to here and Undo what applies; an interrupted run with Retry this step, Resume and Run again; six toasts in one voice; notification routing; and a matrix of where the assistant is reachable on every admin page.
- **Plan §56:** `action_journal` (undo is an inverse entry, redo is undoing the undo, conflicts never overwrite newer text), worker leases and drain-on-deploy resume, four retry layers with a circuit breaker and never-retry rules, a message catalogue with a three-part test, in-app-only notifications, and three integration mechanisms (context provider, action registry, event stream). Architecture §27 has the sequence and state diagrams.

## 2026-12-18 — Agent: library, memory, sessions, agent-built skills and a review agent (plan §54-55, architecture §26)
- **Board section "Library, memory, sessions":** Library navigation, memory list with a clean-up wizard and Forget by scope, an agent-drafted skill awaiting approval (diff, checks), a toolset-from-chat flow, many sessions at once with a clear dialog, and a table of how much the assistant may add on its own.
- **Plan §54:** memory cleaning with 30-day Trash and deletion that reaches embeddings, search and caches; sessions as parallel actors with four-way clearing; skills, prompts, toolsets and specs as versioned data the assistant can draft but you turn on; web search as a budgeted tool; new tools stay a reviewed pull request.
- **Plan §55:** a review agent for screenshots (deterministic detectors first, vision second) that fixes content through proposals and hands product-code bugs to a development agent as a brief; architecture §26 has the lifecycle, clearing and review-loop diagrams.

## 2026-12-18 — Fence change markers (code projects, step CP0)
- **`ins="11"` and `del="9-10"` on a code fence** mark added and removed lines like `highlight=` does, with a green or red edge, a `+` or `−` in the gutter, and hidden "added," / "removed," text for screen readers, so colour is never the only cue. Also works on `ansi` fences.
- **A fence attribute name must now start a word**, so `del=` no longer matches inside `model="…"`.
- Shared with the planned diff-markers item in `IMPROVEMENT-PLAN` §10d.

## 2026-12-18 — Agent: chat screen and floating panel (plan §52, architecture §24)
- **Board `Agent.dc.html`:** a chatbot-style chat screen (centred column, empty state with starters, streaming, queued, error, phone) and a floating panel section (editor and Insights with the panel, the five states, snap and dock, performance rules, what each page hands the panel).
- **Board section "Alive, never stuck", plan §53, architecture §25:** loading and motion vocabulary (compositor-only), launcher states, a time ladder for long tasks, heartbeat, progress and partial events, stall detection, ETA from history, and eleven chat features (steer or queue, plan first, keep working, scrub the run, drag in and out, follow-up chips, compare answers, warm start, slash previews).
- **Plan §52 and architecture §24:** one chat with three ways in (Assistant page, ⌘K quick ask, floating panel); panel shell in the admin app shell; placement code shared with the Companion; GPU-only movement and budgets; page context providers; proposals shown on the page element they concern. Docs and mockups only, nothing built.

## 2026-12-17 — Fenced code is a parser node (code projects, step CP1)
- **`directive::parse` now returns `Node::Code`** for every fence, with its info string, body and line. The renderer draws fences from the tree, so the old pre-pass `preprocess_code_blocks` and its output-line to source-line map are deleted: diagnostics carry the author's own line straight from the parser.
- **A fence closes only on a backtick run at least as long as its opener** (CommonMark), so a four-backtick fence can show a three-backtick example; a closing line with text after it no longer ends the fence.
- **Container directives own their fences** (`Block.code`), the prerequisite for `:::codebase` (ADR-111). Run-button numbering and `code_blocks()` come from one walk of the tree, so the API's lookup by position cannot drift from what the page shows.
- No change to existing posts' HTML; 8 new tests.

## 2026-12-17 — Area tabs are icon + count only; the duplicate "read" chip is gone
- **No progress ring on the area tabs** (header and phone dock): every area, Articles included, keeps its own icon, label and count, so the tab no longer changes shape when it becomes current. The ring, its animated `--ring` property and its CSS are deleted from the boards (`Header`, `Mobile`, `Kit`, `folio.css`) and the app (`AreaIcon` replaces `AreaMark`; `areaProgress` no longer computes a fill).
- **The "read N of M" chip in the header's second tier is removed**: the Articles tab count and its tooltip already say it. "new this week" stays.
- Parity baseline loses the 40 `.hd-ring` lines.

## 2026-12-17 — Code sizes unified on phones and everywhere (one token pair, one inline-code rule)
- **`--code-size` / `--code-lh` (13.5px / 1.72, the board's values) in `_tokens.scss`** now drive every rendered code block and the editor's code block view, which each repeated the numbers. The earlier phone fix (`text-size-adjust`, 2026-11-02) stopped iOS inflating blocks but left the sizing per component, so code could still disagree with itself.
- **Code blocks follow the reader's text size**: inside `.px` the size is 13.5px at the default 17px and scales in proportion (Aa → large/xlarge). Before, the prose and its inline code grew with the setting and the blocks stayed put.
- **One inline-code rule** (`:is(.px, .post-changes, .k-ai-body) :not(pre) > code`, the board's `.84em` chip). "What changed" notes had none and drew in the browser's own monospace; the Ask answer had a second, older chip style.
- **`code, pre, samp` default to the site's code font** (`_tokens.scss`), so nothing falls back to the browser's 13px monospace.
- **Deleted the old `.prose` code styles** (`.prose pre`, `.prose :not(pre) > code`, `.prose pre code`, the `.prose pre.mermaid` reset) and `.prose` from the reader text-size list: the Ask answer was the only user and its text, and inline code, jumped to 19px at the largest setting while its blocks did not.
- **Smoke check** (`smoke/run.mjs`) now also asserts no `code`/`pre` uses the bare browser monospace and that all code blocks in a post share one size.
- Left as is on purpose: the editor's markdown source pane (13px) and raw-source block (12.5px), and the Run output (12px), which are editor chrome and status text, not code blocks.

## 2026-12-17 — Header area tabs redesigned (Header and Mobile boards)
- **Each area tab leads with a line icon in its own colour** (Articles, Series, Wiki, Explore; Library, Analytics, Settings in admin), drawn in anneal's 16-grid, 1.4-stroke language. Only the current area swaps its icon for the read-progress ring, and only when it has progress, so no tab shows an empty ring. The other tabs keep a mono count (`0/3`).
- **The current tab is a soft accent-tinted thumb that slides between tabs** (anneal's tinted pill) instead of a near-black block with an underline. The ring fills over 0.7 s when its count changes; both are time-based and switch off under reduced motion.
- **Grouping:** the reading areas share one capsule and Explore (a canvas, not a list) sits in its own, replacing the lone divider.
- **Tooltips and names:** hovering or focusing a tab says what the count means ("Articles · 9 of 25 read", "Series · 1 of 3 finished"), and that sentence is its accessible name. The names follow the labels set in Settings → Navigation.
- **Phone dock:** icons only, and the current area opens to its name and count (no scrolling row, no scrollbar). The admin dock uses the same icons instead of text glyphs.
- Boards changed: `Header`, `Mobile`, `Mobile2`, and `folio.css` (`.hd-areas`, `.hd-ag`, `.hd-thumb`, `.hd-aicon`, `.hd-ring`, `.dock`). Parity baseline updated for the tab ring (the board sample data has reading progress; an empty local database does not).

## 2026-12-13 — Reading panel fixed; the reading pill moves anywhere
- **Aa panel no longer overflows**: the panel's single grid column grew to the Ambient caption's width, so Width, Font, Lines and Notes ran past the right edge. One `minmax(0, 1fr)` column, a truncating caption ("dim the page") and a viewport-capped, scrollable panel fix it at every width.
- **Size is a drawn slider** (`components/ui/Slider.tsx`, `.k-rng`): visible track, fill and thumb, drag, tap, arrow, Page and Home/End keys; the native range input (no track in some browsers) is gone, and the Appearance width sliders use it too.
- **Free placement** (ADR-113): drag the pill anywhere (mouse, pen, touch), arrow keys (Shift for bigger steps), Home or Reset position to put it back. Kept per browser, clamped inside the window, and the bar and panel open on the side that fits. Replaces the two-corner dock (`useDock`, `dock.ts`, the right-rail reserve and the corner buttons).
- Tests: `placement.test.ts`, `slider.test.ts`, a smoke check for the panel and dragging.

## 2026-12-14 — Code projects added to the improvement plan
- **`docs/IMPROVEMENT-PLAN.md` §10e and work package CP**: the multi-file code block (ADR-111) is planned as six ordered steps: fence change markers, fenced code as a parser node, the reader, the editor with its file explorer, VS Code project import, and Run for projects. It shares its change markers with the 10d diff-markers item, so they are built once. Design stays in `docs/redesign/CODEBASE.md`.

## 2026-12-17 — Agent: recommended answers adopted, P0 read-only findings (nothing built)
- **Decisions** (COMPANION §8): the recommended option of each open question adopted, including auto-apply on drafts (off by default), staged edits on live posts with a working copy, proposal-only appearance, `:::steps` as a new directive, `desc` for fallbacks, a phase-6 preview service, start at P0.
- **AGENT-SPIKE.md**: `rig-agent` 0.46 can pause (step-driven, serializable, resumable) and takes cache points, so the fallback is dropped; sqlx 0.9 migrator can use its own table; dyn ports need boxed futures; the VM is 2 vCPU, so pool sizes are lowered. CPU architecture and live latency remain unverified.
- **AGENT-THREATS.md** and **AGENT-ROLLOUT.md** added.

## 2026-12-17 — Agent plan: threat model, rollout, first run, data lifecycle, guide, more features (nothing built)
- **AGENT-PLAN §46 to §51**: a 16-row threat model with a control and a test per row; rollout order with flags, shadow stage, rollback and kill criteria; first-run flow with demo rows (`is_demo`); backup, restore, export and retention for agent data; documentation deliverables; ten more features (review-link triage, error explainer, reader feedback insights, performance insights, newsletter co-pilot, text capture, quality trends, version watch, link rot guard, anneal reuse).
- **Excluded by the owner:** anything voice, dictation or listening; the audio-edition idea was removed from the ideas bank.

## 2026-12-17 — Agent plan: workflows and scheduling (nothing built)
- **AGENT-PLAN §45, ARCHITECTURE §23**: workflows as versioned data (bounded DAG, typed steps, no code), triggers (manual, schedule with IANA zone, event, state, idle, chained), unique schedule slots claimed with `SKIP LOCKED`, missed-slot, overlap and DST rules, durable timers, failure auto-disable, dry run on recorded responses, a starter library, and the rule that a workflow can only prepare, never publish. Separate from the existing scheduled-publish worker.

## 2026-12-13 — Agent plan: reusable crates, packs, 21 writing features, concurrency (nothing built)
- **Reusable crates** (AGENT-PLAN §33, ARCHITECTURE §13): the harness is app-agnostic crates with domain, ports and adapters apart; a CI check on `cargo metadata`; a toy example host proves reuse; genuine.dev is one host.
- **AgentSpec, toolpacks, domain packs, MCP** (§36, §15): agents are TOML data with allowlists and tier ceilings; packs declare the capabilities they need; MCP servers mount as packs with pinned schemas, and chosen packs are exposed as an MCP server.
- **Concurrency and performance** (§37, §16): run-as-actor, work-stealing tokio plus a bounded CPU pool, priority classes with preemption, deadlines and a cancellation tree, a memory governor for 256 MB, group-commit log, SIMD only through safe crates and only if a benchmark wins (B12 to B16). Honest limits stated: the model call dominates latency.
- **21 more writing features** (§34, USE-CASES 21 to 41): block diffs, `/ai`, claim checks, code-block tests, contradiction finder, SEO, review, repurposing, directive generation and repair, diagrams from specs, choreography, SVG cleanup, fallbacks, screenshot loop, accessibility and motion audit. Keystone: a **directive registry** as data. Owner names that do not exist today (`steps`, `code-group`, `diff`, `fallback`) are flagged with proposals.
- **Depth** (§35): fault-injection tests, upcasters, hash-chained log, prompt registry, policy dry run, golden traces, `agentctl`.
- Agent board (`docs/redesign/Agent.dc.html`) gains sections for these; six new diagrams in AGENT-ARCHITECTURE.
- **Insights throughout the app** (§38, ARCH §17): one engine, deterministic detectors, templates when AI is off, a number verifier, surfaces on home, Library, Analytics, editor, Graph, Calendar, Settings and ⌘K.
- **Does the blog model change?** (§39, ARCH §18): no event sourcing of documents and no saga framework; additive `documents.version`, revision `source` and `run_id`, a `domain_events` outbox and cursors, text-quote anchors, and an owner decision on working copies for live posts.
- **Chat** (§41, ARCH §19): conversations become threads of runs, resumable from the log. **Admin settings** (§42, ARCH §20): 14 sections extending Settings → AI, typed and audited.
- **New directives from the agent** (§34.0.1, §43, ARCH §21 to §22): one registry entry derives everything the agent needs; custom data-only blocks live, new primitives by a reviewed pull request; the agent never edits running code.
- **Ideas bank** (§44) with a suggested order.

## 2026-12-13 — External references on posts
- **Posts list their references after the body** (papers, blogs, articles, videos), like anneal's "Sources and further reading". Each has a type, title, address, optional author or site, and an optional note; each opens in a new tab and shows the site it is on.
- **Editor → Document → References**: add, edit, reorder with the arrows, remove. Author typeahead offers authors already used on other posts. A YouTube link switches the row to Video. A half-filled row shows what it lacks and is not saved yet.
- **Stored in `metadata.references`** (ADR-112), validated on save by `domain::references`: http(s) only, at most 50, YouTube links canonicalised to one watch address. No migration; content backup and revisions carry it already, and the GitHub mirror appends a `## References` list to the article.
- No YouTube thumbnail or embed is loaded, so a visit is not shared with Google before the reader follows a link.
- **Master build fixed**: the chacha20poly1305 0.11 bump (#159) broke `infra/secret_box.rs` (`OsRng`, `generate_nonce`, deprecated `from_slice`), so nothing compiled or passed clippy.
- No board draws references; listed in `docs/redesign/COVERAGE.md` §A.

## 2026-12-13 — Design: multi-file code project block (proposal, nothing built)
- **`redesign/CODEBASE.md`, `Codebase.dc.html` and `CodebaseBlock.dc.html`**: a VS Code-style block for larger code in posts, in anneal's workspace look (file list, tabs, path bar, lit lines, the Post board's step-through player, output panel, status line). The component board is interactive: Next, Play, Run, tabs and the phone Files sheet work. Boards cover the reader (dark, light, phone), the editor node view and inspector, run states, keyboard and screen-reader behaviour, motion and fallbacks.
- **Storage is Markdown, no migration**: `:::codebase "title"` around ordinary fences, `:::step <file> <lines>`. Needs one parser change (fenced code as a `Node::Code` instead of a pre-pass that turns fences into HTML, and length-aware fence closers); ADR-111 (proposed). Run for a project needs a runner protocol change, listed as an open question.
- **Scope settled (owner: "we can add all")**: Run for projects, Copy all and zip download in the block header, change markers shared with the single-block diff markers feature, GitHub-address import, explorer and VS Code import are all in the plan; two questions remain (limits, syntax). Board: "Change markers · copy all · zip".
- **Actions are a typed command set** on a pure project model (files, project, steps, view), so the explorer, keyboard, context menu and any future agent tools share one set of rules and one undo history.
- **File explorer and VS Code import** added to the proposal (Project panel in the editor's left panel with context menu, drag and Move to…, undoable delete; a review-first dialog that reads a folder, .zip or .code-workspace in the browser and says what it left out).
- Registered on the Index and canvas; `dc-files.js` rebuilt.

## 2026-12-13 — Agent use cases mapped to tools, tiers and phases
- **`docs/AGENT-USE-CASES.md`**: the owner's 20 writing requests (titles, grammar, structure, references, SVG and Mermaid, review, rewrite, delete, schedule, memory, history, undo, blocks, links, run programs, code and tests, benchmarks) mapped to tools, tier and phase, with the gaps named: no live web before P5, drafts are not runnable today, sandbox benchmarks are indicative only.

## 2026-12-13 — Agent: publish-class actions are prepare-only (owner decision)
- Owner chose "prepare only": the agent opens the publish, schedule, delete or send dialog with checks run and fields filled; the final button is the owner's. No agent tool executes publish-class actions (AGENT-ARCHITECTURE.md §10, AGENT-PLAN.md §31).

## 2026-12-13 — Agent design: integrated diagrams, UI action layer, agent-driven motion
- **`docs/AGENT-ARCHITECTURE.md`**: eight Mermaid diagrams (components, one run end to end, run state machine, retrieval with the corpus graph, workers, web MCP, data model, trust boundaries) plus the **UI action layer** (one registry for buttons, shortcuts, ⌘K and the agent; tiers; auto-apply with Undo run; owner decisions where it meets the safety rules) and **agent-driven motion**.
- AGENT-PLAN.md §31 and §32 with phased checklists; COMPANION §4.8 and open questions 9 to 12 updated.

## 2026-12-13 — Agent docs: build in-house, crates as references
- Owner decision: the agent harness is written in-house in Rust; ADK-Rust, Swiftide and AutoAgents are read for design only (AGENT-COMPANION.md §3.1, AGENT-PLAN P0, ADR-110). Library dependencies (rig, sqlx, pgvector, rmcp) are unchanged.

## 2026-12-13 — Agent docs: Rust-native agent crates considered
- **AGENT-COMPANION.md §3.1** lists ADK-Rust, Swiftide, AutoAgents and others, with seven adoption criteria; the P0 spike now decides adopt, partial or skip per crate. Corrects the first draft, which understated what exists in Rust.


## 2026-12-13 — Decision doc: agentic writing and reading companion (ADR-110, proposed)
- **`docs/AGENT-COMPANION.md`**: recommended architecture (Rust only inside the API, run state machine, tool registry, Postgres memory, proposals the owner accepts), safety and cost model, verdicts on the 13 projects the owner listed, phased plan and open questions. Research only; nothing built.
- **`docs/AGENT-PLAN.md`**: the build plan, 30 sections: harness, tools, skills, memory, RAG, persistence, sandboxes and handles, permissions and stop rules, hooks and error recovery, sub-agents and routing, recorder and evals, checkpoints and rollback, verifier, stagnation detection, parallel branches, caching and replay, wakeups, idempotency ledger, quotas, credential broker, validation, tool discovery; performance budgets and benchmark gates (§8); scoped-out list; checklist by phase P0 to P6.
- ADR-110 added as proposed.

## 2026-12-13 — Plan: blogger features for the reader and editor
- **`IMPROVEMENT-PLAN.md` §10d** lists nine picked features (reader corrections, Markdown twin, notes to self, code diff markers, reader reach in the outline, snippet library, site-wide find and replace, link cards and embeds, pinned reference pane), each with what it reuses and which board it needs. Planning only; nothing built. "Listen to your draft" was deliberately left out by the owner.

## 2026-11-02 — Settings → Featured preview shows the lead's cover
- **The preview's lead card was blank where the cover belongs**: `FeaturedPreview` never rendered art. It now draws the post's `PostCover` (own cover, else the topic's), the same as Home's lead.
- **Narrow rail**: the grid switches to one column by the preview's own width (container query), and the "Side n · picked" labels no longer wrap. `FeaturedPreview.test.tsx` checks the lead card carries cover art.

## 2026-11-02 — Deploy agent installs with one command
- **`scripts/install-deploy-agent.sh`** replaces the five manual setup steps: checks prerequisites, creates or reuses the token (`/etc/genuine-deploy-agent.env` and `.env`), installs the systemd unit fitted to the checkout and user, verifies the socket answers, and redeploys once only if the API lacks the token. Idempotent.
- Works from a root shell too (key-only boxes whose deploy user has no sudo password); it then runs git, docker and the unit's user as the checkout's owner.
- DEPLOY.md leads with the command, and Settings → Deploy shows it when the agent is not installed.

## 2026-11-02 — Phone: tables get the board's single frame
- **Renderer wraps every table in `.tbl-x`** (`frame_tables` in `html.rs`, `RENDERER_VERSION` 6 so stored posts re-render at startup): the frame was on a `display: block` `<table>`, which WebKit draws twice (outer box plus inner table box). The board's `.tbl-x > table` structure is now the real one; `_post.scss` styles that and drops the old `.px table`.
- Inline code chips in table cells no longer wrap mid-chip (`white-space: nowrap`; the frame scrolls instead). Oversized table text and tall rows on the phone were the same iOS text inflation fixed above.
- The 390px post smoke check now also fails on an unframed table, table text over 14px, or a wrapped chip.

## 2026-11-02 — Phone: code no longer inflated by iOS, post floats docked
- **`text-size-adjust: 100%` on `html`** (`_tokens.scss`): iOS Safari was auto-inflating the wide, scrolling code blocks to about 1.3x (13.5px drawn at about 18px), so lines clipped after ~25 characters. Nothing set it before.
- **Next-part bar and contents pill share one bottom row** (`_post.scss`): the bar floated 80px up, over the article text. Both now sit at 16px plus the safe-area inset, side by side, and the post frame pads its bottom so the last lines clear them.
- **Smoke check** (`smoke/run.mjs`): a post at 390px asserts text-size-adjust, code font-size at most 13.5px, and the floats clear of each other and the bottom edge. WebKit itself could not be installed in this environment, so the inflation was diagnosed from the screenshot (18px measured vs 13.5px styled) and the check runs in Chromium.

## 2026-11-02 — Phone: topic names and avatar initials no longer blanked by the touch hit area
- **Root cause:** the `(pointer: coarse)` rule in `_kit.scss` gave every control an invisible 44px hit area on `::before`. `a.k-tp` already draws its dot on `::before` and `.k-av` its initials on `::before`, so on touch screens the dot became a 44px topic-coloured blob painted over the topic name (Home topic cards) and the avatar lost its initials. Not WebKit-specific: any touch device hit it.
- **Fix:** those two get their hit area on `::after` (`:is(.k-av, a.k-tp)` in the same media block); everything else is unchanged.
- **Smoke check:** every phone page now fails if an avatar has no initials or a topic link's dot is wider than 12px (`blankLabels` in `smoke/run.mjs`).

## 2026-11-02 — Covers pick their drawing from the frame's shape; real-page check
- **`CoverArt` emits both canvases** and the frame decides (`@container (max-aspect-ratio: 9/5)` in `_cover-art.scss`): near-square frames such as the Library grid (about 183x150) show the narrow drawing at full size, wide ones (Home Latest 394x150, phone 328x150) show the wide one. The per-canvas keyframe constants (`--span`, `--shift`) make sweeps and rotating hands correct in both. Hand-laid-out wide motifs have only the wide drawing.
- **New `npm run` check for the real pages:** `node cover-sheet/pages.mjs` loads Home Latest and the Library grid of a running site (backend seeded + frontend) at 1440 dark/light and 390 and fails on any cover cut by its frame or under the badge or read chip. Run `cards.mjs` first at 393, 330, 300 and 183 wide, dark and light.
- Fixed at source: clock-replacement ring, IVF centroids.

## 2026-11-02 — Caption plate, full-height covers, bolder strokes
- **The caption now sits on a plate over the drawing's corner** (`.cva em`) instead of reserving a strip, so a cover uses the whole frame below the badge row and read chip (36px). `SPREAD` is 1.6, dots grow 1.25x with the spread and cover strokes are heavier, so drawings read bolder next to the topic animations.
- Edge-spilling covers were fixed at source (B-tree centres, queue/deque entry points, LRU slots, LSH planes clamped to the frame, parser tree depth). Rotating groups (`a-spin`) are only moved, never stretched, so an arm cannot outgrow the circle it sweeps.
- `cards.mjs` ignores the caption (it sits on its plate) but still fails on any shape under the badge or read chip, clipping, empty frames or non-vector covers. Median fill: 68% at 393px, 81% at 330px, 86% at 300px.

## 2026-11-02 — Every cover drawn on the wide canvas (`widen`)
- **One rule for all covers**: `motifs/wide.tsx` `widen()` post-processes any motif authored on the narrow 240 canvas: x/cx/x1/x2/width, path and polygon x coordinates (absolute re-centred, relative scaled), `--dx` travel, scripted-keyframe `translate` and rotate pivots are spread by `SPREAD` (1.5) around the centre; heights, radii and strokes stay, so circles stay circles. Function components (`Hop`, `Link`, the keyframe sheet) are expanded first. `CoverArt` always uses the 360-wide viewBox. This replaces the per-helper spread added a commit earlier (removed from `story.tsx`). Only the 12 hand-laid-out compilers motifs (`NATIVE_WIDE_MOTIFS`) skip it.
- Hard-coded CSS travel was widened to match (`cva-flow`, `cva-sweepx`, spin pivot). The cover frame clears the badge row (36px) and the caption (26px) so the wider drawings stay out from under them.
- `cards.mjs`: overlaps need a real intrusion (4px slop for strokes), sweeping overlays (`.band`, `.a-scan`) are ignored, and it prints `medianFillPercent`. Passes on all 349 at 393px, 330px, 300px, dark and light, 1x-3x.

## 2026-11-02 — Wide canvas pilot: compilers covers fill the card
- **Covers can now be authored on a wide canvas** (`WIDE = 360` in `motifs/draw.tsx`, about 3:1 against the visible rows, the proportion of a card's cover frame) instead of the narrow 240-wide one every motif shared. `CoverArt` sizes the viewBox from `WIDE_MOTIFS`, so a wide motif is fitted whole like any other.
- **Pilot: the 12 scripted compilers motifs in `compilers.tsx`** (lexer, parser, const-fold, dead-code, inline, cfg, regalloc, isel, mark-sweep, copying-gc, jit, pipeline) were re-laid out on it: positions spread across the width, shapes and icons larger. The old narrow layouts are replaced, not kept. The 16 in `compilers-more.tsx` and the other families are still narrow.
- `cards.mjs` now reports `medianFillPercent` (width the drawing spans across the card frame): the 12 wide motifs reach about 60% (up from about 41% for the catalogue as a whole); the topic animations reach about 85%.

## 2026-11-02 — Sample posts back on their topic animation
- **The 25 sample posts no longer carry article covers.** Next to the topic animations (the quality bar) the catalogue drawings read small and sparse on a card, so `infra/seed_covers.rs` now withdraws exactly the cover each post was seeded with (`cover-withdrawn:<slug>` ledger key, only `origin = 'seed'` posts whose cover still equals the seeded pick); a cover the owner chose, or any edited post, is untouched. The posts show their topic's animation again.
- Catalogue covers keep a faint dot backdrop and sit lower in the frame (tighter top/bottom insets); `cards.mjs --topics 1` renders the topic animations beside them for side-by-side review. Known gap: the drawings are ~2:1 and a card cover is ~2.6:1, so they fill the frame's height but only about 55-60% of its width until they are redrawn wide.

## 2026-11-02 — Card covers fitted whole, with a card-frame check
- **Catalogue covers were cropped on cards.** They are drawn at 1.9:1 but a card's cover frame is about 2.6:1 on desktop, and `CoverArt` filled it with `slice`, so roughly a third of every drawing was cut off and what was left ran under the category badge, read chip and caption. `CoverArt` now fits the drawing whole (`meet`) in a zone below the badge row and above the caption (`styles/_cover-art.scss`), so nothing is cropped or overlapped at any card width. Covers are live SVG vectors (no canvas, raster or composited layer), so they stay sharp at every pixel ratio.
- **Redrawn:** `rust-lifetimes` and `dist-replica` were a few unlabeled bars; they now carry `'a`/`'b`/`'c` and leader/replica labels (new `.tx` text style). `sys-ray-trace` rays are clamped to the frame.
- **New check `npm run covers:cards`** (`cover-sheet/cards.mjs`, see `docs/COVER-CONTACT-SHEET.md`): renders all 349 covers inside the real card frame with badge, chip and caption, screenshots them, and exits 1 on clipping, shapes under a label or caption, a near-empty frame, or a cover that is not a plain vector.

## 2026-11-02 — Sample posts get cover animations
- **All 25 sample posts have a catalogue cover** instead of falling back to their topic's animation. Each pick was chosen by hand from the editor's suggestion scores (`infra/seed_covers.rs`): the lock-free queue draws compare-and-swap, hazard pointers draw read-copy-update, memory ordering the store-buffer animation, Tokio's scheduler green threads, SKIP LOCKED a message queue, the eight parser parts eight different animations.
- **Reaches prod without touching the owner's writing**: each pick is its own `cover:<slug>` ledger key, applied once and only to a post still `origin = 'seed'` with no cover; an owner edit (which relabels the post) or a cover they chose is never overwritten. Hiding the sample clears the keys with the posts. A dev refresh (`seed_refresh`) no longer drops a post's cover.
- A frontend test reads the table and fails if a motif is renamed or a seed differs from what the editor would offer.

## 2026-11-02 — Parity: class collisions and a broken font token
- **`var(--code)` was never defined in the app**, so the Settings audit log, the other `--code` mono tables and code panels fell back to Inter 14px (the declaration was invalid). They now use the app's `--mono-code` (Fira Code), as the boards do.
- Security audit log uses the board's `an-log` base with `sec-log` only narrowing the columns.
- Removed the old global `.lead` (15px) that leaked onto `.fpc.lead`; the board's own `.lead` (folio.css) is in its place.
- Header optional widgets renamed `hd-opt` → `hd-widget`, freeing `hd-opt` for the board's palette row.
- Finding: at 390px the desktop boards (Writing, Post…) have no phone rules, so comparing them there only measures the board shrinking; the phone design lives in the `Mobile`/`Mobile2` boards, which the app follows.

## 2026-11-02 — Parity: board `.cap` caption restored
- Added the board's plain `.cap` (400 weight mono caption, `folio.css`) to `_base.scss`; the app had only scoped variants and no base class. Writing's "Showing x–y", year count and month letters now use `.cap` as the board does and keep `.wri-cap` (500) only where the board does. Writing 29 → 26 deviations per theme.
- Checked the other open items against the boards and found no code fault: the 9.5px `COLLECTIONS`/`CONTENT` rail labels are the board's own size; Extras' `.xg`/`.why` are the board's showcase scaffolding and `.k-ty`/`.wl` exist in the app's CSS but the compared post has no type token or wikilink in view.

## 2026-11-02 — Reader growth: digest, Atom feeds, most read on Home, end-of-post subscribe (ADR 109)
- **Newsletter digest** (board `Email`, Digest tab): weekly (Mondays) or monthly (the 1st) at 09:00 UTC, switched on in Settings → Newsletter, which also shows the next send, how many chose it and how many posts it would carry. A subscriber chooses it in the end-of-post prompt or from any email's footer (`/newsletter/digest/{token}/{on|off}`); they then get one email per period instead of one per post, with their topics and followed series respected. A period with no posts, or none for that subscriber, sends nothing. Turning the digest off puts everyone back on every post. Migration `0079`, additive.
- **Preview and test send** for the digest in Settings, rendered from the real posts (the latest ones if the period has none yet) and the real most-read list.
- **End-of-post subscribe prompt** (board `Post`): in the flow after the end bar, never a popup; "Not now" or subscribing hides it on that browser; offers the digest only while one is on.
- **Most read this month on Home** (board `Main`), from real visits, hidden until there are any.
- **Atom feeds** beside RSS and JSON Feed: `/feed.atom`, `/til.atom`, `/topics/{topic}.atom`, `/series/{series}.atom`; autodiscovery links on every topic and series page, on a post that belongs to a series, and site-wide; Caddy and the dev rewrites route them to the API.
- Tests: schedule slots across week, month and year boundaries, digest selection per subscriber, digest and new-post email rendering, Atom entries, and a Postgres test that digest subscribers skip per-post mail only while a digest is offered.

---
---

## 2026-11-02 (parity: every ReaderPlus state reached)
- Demo seed: `reading-a-queue-diagram` (two pictures, for the image viewer), `demo:change-diff` (a change note whose two kept versions differ — the earlier note swapped text the post never held, so "Show changes" drew nothing), and `forty-five-edited-paragraphs` (more changed paragraphs than the view shows, one added paragraph).
- Parity harness: fake speech voice (headless Chromium has none, so Listen's highlight never showed), text-exact selection, `top`/`viewport`/`clickSelector`/`waitFor` steps, a glossary term and read history for the unseen-change banner; `PARITY_VERBOSE=1` prints why a step failed and screenshots it.
- Reached now: `.lbx`, `.ls-say`, `.sel-def`, `.info`, `.mine`, `.add`, `.ch`, `.hk`, `.flag`, `.gap`. ReaderPlus has no board class missing from the app. Extras still lacks `.k-ty` (its runnable sample has no type annotation), `.why`, `.wl`, `.xg` (sheet scaffolding).

## 2026-11-02 — 112 more cover animations: 349 in all, with Concurrency and Testing families
- **Catalogue grows from 237 to 349 covers**, aimed at the thin areas: Rust 8 → 27 (drop order, NLL, RefCell, Arc counts, Pin, waker, repr layout, `?`, monomorphization, iterator chains, panic unwinding and more), Hashing 6 → 22 (Merkle tree and proof, hash chain, double hashing, Robin Hood, hopscotch, resize, count-min, HyperLogLog, MinHash, rolling hash, salting, content-defined chunking, birthday, two choices), Data structures 10 → 31 (stack, queue, deque, ring buffer, dynamic array, linked-list reverse and cycle, B+ scan, red-black, splay, treap, persistent tree, binomial heap, Fenwick, rope, k-d tree, quadtree, sparse table, monotonic stack, bitset, adjacency matrix), Compilers 12 → 28 (SSA phi, unrolling, strength reduction, CSE, LICM, type inference, scopes, bytecode VM, tail calls, closures, shift-reduce, live ranges, linker, refcount cycles, escape analysis, incremental builds).
- **Two new families**, `conc` (Concurrency, 25: locks, semaphore, barrier, condvar, thread pool, work stealing, fork-join, channels, actors, event loop, spinlock, priority inversion, dining philosophers, memory ordering, lost update, RCU, select, cancellation, lock striping, run-once, pipelines, coroutines, thread-local, Amdahl, green threads) and `test` (Testing, 15: property shrinking, mutation, fuzzing coverage, snapshot, mocks, flaky tests, coverage, fixtures, fail-the-nth-call, deterministic simulation, contracts, load ramp, sharding, differential, boundary values). Both appear in the editor's cover picker and the AI prompt; they are not topic-cover families, so no backend change.
- Each new cover is a distinct idea (the 8 near-duplicates pruned earlier were the guide) with its own suggestion keywords; the suggestion tests still pass. Drawing code is in `motifs/{rust,hashing,structures,compilers,concurrency,testing}-more.tsx` on a small shared kit (`motifs/story.tsx`: waypoints, pops, glows, spans), registered in `motifs/more.ts`.
- Checked with the contact sheet: no static covers, no drawing spilling out of the frame, in dark and light themes, at phone width and at hero size; frame-rate numbers are in `docs/COVER-CONTACT-SHEET.md`.

---

## 2026-11-02 — Writing flow: reader preview, publish checks, share step (ADR-107)
- **Preview is the site's post page** in a frame (`/draft-preview`, `PreviewPane`), live from the draft, at Phone 390, Tablet 820 or Desktop 1180 and in dark or light; both choices are remembered. Replaces the old title-and-body preview, which could not show breakpoints, rails, cover or series.
- **Publish dialog rebuilt as checks, then share** (board `WritingFlow`): Must fix / Worth a look / Notes / Looks good, a search snippet and share-card preview, and a button on each row that closes the dialog and jumps to the field or block. Only an empty title, empty body or taken slug blocks; missing alt text and dead links are advice (alt text was an error before). New checks: empty body, no cover picture, no tags. A wikilink with no page is no longer reported twice.
- **After publishing**: copy link, share text (Short with X's 280 count, Thread, LinkedIn) and the share card, plus what happened: email queued for N subscribers, the GitHub mirror run (polled), home featured. It reopens on the right step when a first publish moves the editor to the new address.
- Save state, autosave and History with compare/restore were audited and already match the Editor board; unchanged.
- **Fix: `Caddyfile` had committed merge-conflict markers** (runnable-code merge) that would have stopped Caddy parsing on deploy; both sides are kept. `/draft-preview` alone may be framed by the site.
- Found while verifying in a browser: an async server component (`GithubLinks`) inside a client-rendered `PostPage` hangs the page; `PostPage` takes `preview` and skips it.

## 2026-11-02 — Monthly restore drill (ADR 108)
- **Restore drills prove the backups restore** (Settings → Backup → Restore drill, board `Backup`; migration `0078_restore_drills`): the app restores the newest GitHub content backup into a throwaway database on the same server and checks it against the live one; the host restores the newest nightly dump into the `restore-check` container. Checks: the backup loads, no live document older than the backup is missing, every published document renders, slugs are unique, every `/uploads/` image the posts use exists. Live-against-restored row counts are shown. Nothing live is written.
- **Monthly and on demand**: the app starts a drill on the 1st at 04:00 UTC and "Run a drill now" starts one at once. The content drill runs in the API; the dump drill is queued and claimed by the new `scripts/restore-drill.sh` (cron, every five minutes), which runs `scripts/restore-check.sh --drill <id>` (extended, not replaced) and reports through `/api/ops/restore-drills`.
- **One verdict everywhere**: `ok`, `never proven`, `failing` (with the failed check's reason), `stale backup`, `overdue`, `stalled`. Shown on the public Status page (verdict only), the content health card (a failing or stale backup ranks above broken links) and Settings → Backup. A failed drill raises a notification.
- **Disaster recovery runbook**: `docs/DISASTER-RECOVERY.md`, a one-page rebuild on a new VM (dump or GitHub content only, env vars, DNS, cron).
- Tests: Postgres integration tests for a faithful backup, a missing image, a document missing from the backup, and the claim/report cycle (`tests/restore_drill.rs`); verdict rules, monthly slot and check wording as unit tests; the scripts were run end to end against a real API and Postgres.

---

## 2026-11-02 — Search: typo tolerance, marks in the opened post, More like this (ADR-105)
- `/api/search` falls back to trigram close matches when nothing matches exactly (`close_matches` flag; the palette says "No exact match … Showing close ones"). Why: a mistyped word returned nothing.
- Opening a search result carries the typed words (`?hl=`); the post marks every match, scrolls to the first, and a find pill steps next/previous (Enter, Esc clears). Smooth scroll is off under reduced motion.
- Editor, Document tab: "More like this" lists close published posts (`GET /api/admin/docs/{slug}/related`, vector then tags) with a Link button that inserts a `[[wikilink]]`.
- Board: `docs/redesign/SearchInPost.dc.html`. Audit found snippets in results and the post's Related block (rail and end bar, tag fallback) already shipped, so they are unchanged.

## 2026-11-02 (editor AI errors)
- Editor "AI request failed" now shows the server's own reason (feature switched off, monthly cap spent, provider error) instead of always blaming the API key; gateway timeouts and network drops get their own copy. Why: with a working key, a 403 from the Rewrite/Continue switch or the cap read as a key problem.

---

## 2026-11-02 (parity: more reader states reached)
- Floating surfaces (`.ed-pop`, so the selection toolbar, note and popovers) now use the board's glass: 82% panel mix, blur, 80% border.
- Rename: `.rdl-say` → `.ls-say`; the "updated since you read it" banner is `.callout.info` as on the board; `.diff .dh` 10.5px, `.diff` margin as drawn.
- Parity harness: `viewport`, `clickSelector` and `waitFor` steps (the hover card waits for `.hc`, re-hovering once, instead of a fixed delay); ReaderPlus seeds a finished series and three reading-pace samples, then visits the series page, a part at phone width, the viewer, Listen playback and Define. Reached now: `.done`, `.medal`, `.pbar`, `.nx`, `.mine`, `.hc`. Still unreached: `.lbx` (the featured post has no picture), `.ls-say` (headless Chromium has no speech voices), `.sel-def` (selection is not a glossary term), `.info` (no unseen change note on the featured post).

## 2026-11-02 — Sample-content switch and GitHub content backup (ADR 103, 104)
- **Sample content on or off** (Settings → Sample content, board `SampleContent`): `documents.origin` / `series.origin` mark what the seed wrote (migration `0077`); hiding previews counts, keeps anything a reader reacted to or the owner edited, removes the rest with its demo activity in one transaction, and showing it again re-seeds without touching the owner's slugs. `GET/PUT /api/admin/sample-content`, `GET .../preview`. Unset still means on; Settings asks once.
- **Backup to a private GitHub repository** (Settings → Backup, board `Backup`): "Back up now" and a daily or weekly schedule export all writing as Markdown with front matter plus JSON collections and push one commit only when something changed. Token sealed with `secret_box`, public repositories refused, runs in `content_backup_runs`, failures notify and are audited. Import (preview, apply) adds what is missing and never overwrites. See `docs/CONTENT-BACKUP.md`.
- New shared modules `infra::github_repo` (one-commit client) and `infra::secret_box` (sealed credentials), reused by Publish.
- Tests: front matter round trip, slot scheduling, import verdicts, secret box; Postgres tests for hide/show without clashes, export → import → export identity, and import never overwriting (`tests/sample_content_and_backup.rs`, set `TEST_DATABASE_SERVER_URL` to run without Docker).

## 2026-11-02 — Cover polish: 245 → 237 animations, bugs fixed, suggestions tuned
- **Removed 8 near-duplicates**: `devops-branches`, `rust-branch` (→ `tip-git-branch`), `cloud-cdn` (→ `cache-cdn`), `web-load-balancer` (→ `cloud-load-balancer`), `micro-token-bucket` (→ `web-rate-limit`), `sys-http-multiplexing` (→ `web-http-versions`), `dist-mesh` (→ `dist-gossip`), `sec-hash` (→ `hash-avalanche`). Their keywords moved to the survivor, and `RETIRED_MOTIFS` maps old ids so a post that pinned one keeps a cover.
- **Redrew** GitOps (drift → operator notices → git's version applied) and git branch/merge (fork, feature commits, merge commit) as sequenced scripts; the fragment shader is one sweeping band instead of 84 blinking cells.
- **Fixed three covers** whose SVG `transform` was overridden by the cover animation CSS (`tip-focus` ring, `rust-cas` head, `sys-clock-replacement` highlight): positions are drawn directly now.
- **Cost**: dropped the animated `drop-shadow` on `.trace`, `contain: layout paint style` on `.cva`, smaller knapsack table.
- **Suggestions**: longer matched terms win ties; unmatched posts offer their topic's own family first; removed generic keywords (`explain`, `lock`, `build`, `bucket`); added Postgres/MySQL/SQLite, Rust error-handling and hash-digest terms. Tests cover 10 realistic titles, the retired-id mapping and the topic fallback.
- **Contact sheet**: `frontend/cover-sheet/` (`render`, `analyze`, `perf`), documented in `COVER-CONTACT-SHEET.md`.

---

## 2026-11-02 — ReaderPlus and Extras: board names for the series bar, completion card, viewer, feeds
- Renamed to the boards' names where they are the same element: `part-bar`/`-step`/`-next` → `pbar`/`st`/`nx`, `sr-done`/`sr-medal` → `done`/`medal`, the image viewer's `img-lightbox`/`lb-btn` → `lbx`/`nav` (`x l r n cap pic`), `fd-row` → `feed`, the Up-next block gains `upn`, the Listen rows are `ls-row`, "My highlights" uses the kit `sech`.
- Rust primitive types (`usize`, `u8`, …) are `k-ty`; the grammar scopes them like `let`, so the token's name decides.
- Harness: the selection toolbar and note popover open (the article body, not the lede, is the selectable root), the hover card waits for its index, and Run output is reached through a runnable TIL note added to the demo seed.
---

## 2026-11-02 — Deploy from the admin (ADR-106)
- **Settings → Deploy** (new board `Deploy.dc.html`, four states and the confirm dialog): live vs latest master, the commits not yet live, Deploy latest, Roll back, live log tail and the last 10 deploys. Buttons are disabled with a reason when the agent is missing, unreachable or a deploy is running.
- **Host-side deploy agent** (`deploy/agent/deploy_agent.py`, `ops/deploy-agent.service`): runs `deploy/deploy-manual.sh` on the VM over a unix socket with a bearer token, one deploy at a time, only commits on `origin/master`, logs and results kept on disk, token scrubbed from output, interrupted deploys marked after a restart. No container gets the Docker socket. Protocol tests in `deploy/agent/test_deploy_agent.py`.
- **API**: `GET /api/admin/deploy`, `GET /api/admin/deploys/{id}/log`, `POST /api/admin/deploys/{latest|sha|rollback}` (passphrase asked again, wrong guesses share the sign-in lock-out, 6 starts an hour, audited by the existing middleware). `ApiError::Conflict` (409) added. An unreachable agent answers 503 and the panel says so.
- **Optional GitHub route**: `GITHUB_DEPLOY_TOKEN` lets the panel dispatch the CI workflow; CI's `images` and `deploy` jobs now also run for a `workflow_dispatch` on master.
- One-time VM steps are in DEPLOY.md, "Deploy from the admin UI".

---

## 2026-11-02 — ReaderPlus and Extras: code block, selection toolbar, change dates
- **Code blocks are the board's `.cb`** (ADR-102): `figure.cb` with `.cb-h`, `.fn`, `.lang`, `.sp`, `.cb-cp`, numbered `.ln > .g + .tx` lines and the kit's `k-kw/k-ty/k-fn/k-str/k-num/k-mac/k-lt/k-com` tokens. The renderer maps TextMate scopes to those kinds itself instead of emitting syntect's scope classes, so a line is well-formed alone and the span-replay code is gone. `_code-highlight.scss` and the `.code/.chead/.code-line` styles are deleted; the syntax colours are theme tokens in `_tokens.scss`. `RENDERER_VERSION` is 5, so stored posts re-render at start.
- **Selection toolbar, note popover and definition are the editor's popover**: `ed-pop ed-bub`, `ed-pop note-pop` and `sel-def`, as ReaderPlus draws them; `.hl-pop/.hl-bub/.hl-note/.hl-def/.hl-sw` are deleted. `.ed-pop` gets the board's entry animation.
- **Fixed a server crash on any post with change notes**: `changeDay` lived in a `"use client"` module and the server-rendered post page called it. It is a plain helper in `lib/changes.ts` now.
- **Demo seed**: two change notes (one with a kept diff) on the lock-free post and a TIL note, so the post's "What changed", "Show changes", `/changelog` and `/til` have rows to show.
- **Parity harness**: `hover`, `select` and seeded `storage` steps; the Extras sheet visits a hover card, `/til` and `/newsletter`; ReaderPlus opens the highlights panel, selection toolbar, note popover, Listen and reading settings and visits `/changelog`, `/feeds`, `/glossary`, `/til` and `/writing`. Both boards run against the post that has change notes.

## 2026-11-02 — Small header text bumped everywhere

- Added a small-text scale (`--fs-crumb` 13px, `--fs-sub` 16px, `--fs-lab` 12px, `--fs-cap` 12px) in `_tokens.scss` and the boards' `folio.css`. The owner found breadcrumbs ("Admin / Library") and page subtitles too small.
- Breadcrumbs (`.ly-crumb`, `.crumb`) 11 to 13px, page subtitle (`.ly-sub`) 14 to 16px, uppercase section/field/table labels (10 to 11px) to 12px, captions (`.cap`, `.k-cap`) 11 to 12px. Applied in both the app styles and `folio.css` so parity stays 1:1.
- Not changed: chips, pills, kbd, tree rows, status bars (dense controls, not headers).

---

## 2026-11-02 — Wheel no longer trapped by sideways scrollers
- Code blocks, tables, diagrams, math, tab strips and toolbars used `overscroll-behavior: contain` on both axes, so the vertical wheel over them never reached the page. They now contain only the x axis (`overscroll-behavior-x`); the Run output pane chains at its edges. `lib/scrollChaining.test.ts` guards against the pattern returning.

## 2026-11-02 — Server view covers the whole VM (ADR-102)
- Memory, swap and uptime read from the host's `/proc` instead of `sysinfo`, which reported the API container's 256 MB cgroup cap as the machine's RAM; tiles now say Host CPU / Host memory / Host disk.
- New Postgres volume disk panel and Host up row; compose mounts `pgdata` read-only into the backend at `/host/pgdata`.
- History CPU points are the minute's mean of the 3 s readings, so spikes between samples are no longer missed.

---

## 2026-11-02 — Post end spacing
- Everything under the article (reactions bar, series completion card, up-next nav) sits in one `.post-end` grid with a single 14px gap; the completion card used to touch Keep reading because a sibling-margin rule never matched.
- Copy link and Share wrap together so Share no longer strands alone; Keep reading shows 3 cards so the grid fills evenly.

## 2026-11-02 — Publish posts to a public GitHub repo
- Settings → Publish (board `Publish`): one public repository mirrors published posts; modes Articles and code / Code only / Articles only, licence, automatic sync on publish, edit, unpublish and delete, "Sync now", a preview of the file tree and the sync history (migration `0076_github_publish`, ADR-100, [PUBLISH-TO-GITHUB.md](PUBLISH-TO-GITHUB.md)).
- One GitHub Discussion per post, created on first sync and linked from the post page with "Discuss on GitHub", "View source" and "Open on GitHub".
- `render::code_blocks` returns every fenced block; `runnable_code_blocks` now filters it.

---

## 2026-11-02 — Saved views on the server; legacy check green
- Library saved views are stored per owner (migration `0075_library_saved_views`, `GET/POST /api/admin/library/views`, ADR-099) so they follow the owner across browsers; views left in the browser are moved over once. Additive only.
- Removed the unrendered `.rail-tab` from `_kit.scss`'s touch-target list, which made `npm run parity:legacy` fail on master.

---

## 2026-11-02 — Ask AI everywhere it helps, only when it can work (ADR 098)
- One availability answer: `GET /api/admin/ai/availability` says per feature whether it is ready, has no key, is switched off or is over the monthly cap (`AiFeatures::availability`, unit-tested); the public reading companion status uses the same rule.
- One frontend gate (`useAiGate`) and one control (`AskAiButton`, disabled with the reason and a cost hint). Migrated to it: the editor's AI state, ⌘K Ask tab and `?` shortcut, Library "This week", Ask your analytics. Settings → AI refreshes it on save and test.
- New: reply drafts for comments and guestbook notes (`AiFeature::Reply`, `POST /api/admin/ai/reply-draft`; only that message and the post title are sent; nothing is posted), "Explain the trend" in Analytics, "Suggest an outline" in the editor's AI tab. Settings → AI gets a "Draft replies" switch.
- Settings → AI: "Test connection" shows the failure reason under the key field and a confirmation when it works.
- Added `AskAi.dc.html` board and `AI-PROD-CHECKLIST.md`.

## 2026-11-02 — Mobile: Settings → Appearance no longer widens the page
- `.k-seg` scrolls inside its own box (and contains overscroll) when its segments are wider than the screen: the seven theme families made Appearance 199px wider than a phone.

## 2026-11-02 — Mobile parity baseline
- `parity/baseline.txt` now holds the known deviations at 820, 390 and 360 (dark and light) as well as 1440, so the mobile layout can only get closer to the boards. Run `npm run parity:mobile`; a width run judges only its own widths and leaves desktop and phone-frame entries alone.

## 2026-11-02 — LibraryToday and OpsExtras parity
- Library: the Today panel and saved-views row take the board's own classes (`lt-task`, `lt-views`) in place of the old `lb-*` ones, and a post going out today now shows its countdown (`in 2h`) with its title linking to the editor, as drawn.
- Parity harness: OpsExtras also visits Author tools for the content-health rows, and reports one browser crash to the throwaway parity database first so the Errors list has a group to compare (it was always empty, so its rows counted as missing).
---

## 2026-11-02 — ⌘K utilities: calculator, units, dates, zones, bases, colours, writing helpers (ADR 097)
- New pure module `frontend/lib/tools/` (unit-tested): safe expression parser with percentages, functions and bit operations; unit conversion (length, mass, temperature, data decimal/binary, time, speed, volume, area); date maths ("in 3 weeks", "days until christmas", between, weekday, ISO week, unix); time zones through `Intl`; number bases; hex/rgb/hsl/oklch colours and WCAG contrast; word count and reading time (200 wpm, as the renderer), slugs, case conversion; base64, URL, HTML, JSON, UUID and SHA hashes.
- The palette shows the answer as a Result group with a preview of other forms; ↵ copies (with a toast), ⌘↵ inserts into the open editor; used lines go to recents. `=` asks for tools alone. In the editor, "Insert <template>" commands appear once searched for.
- Board `SearchTools.dc.html` added and a parity step (`type` in `screens.mjs`/`run.mjs`).
- The input's focus line is now the footer's animated RGB wave (time-based, still under reduced motion), on the Search boards too.

## 2026-11-02 — Mobile: touch targets on every key page
- **Parity compares the closest element, not the first**: a class can sit on different elements on the board and in the app (a warning callout against an info callout), so the harness keeps up to eight distinct elements per class and matches the pair that differs least. The baseline was re-measured (1,821 down to about 1,400 in dark for the boards compared before) and ReaderPlus is also compared on the changelog, feeds, glossary and TIL pages. A full run is 76 comparisons.
- Touch screens (`pointer: coarse`) get an invisible 44px hit area around header controls, chips, small buttons, footer links, card titles, breadcrumbs and graph panel controls; the boards' look is unchanged. Text fields are 44px tall on touch.
- Smoke: phone checks now run as a touch phone, count the hit area, and hold buttons and fields to 44px and links to 32px; `--only <text>` runs a subset of checks. Fixed a start-up crash in the phone checks.

## 2026-11-02 — Mobile: featured row, mobile parity, phone smoke checks
- **Parity harness covers seven more boards**: Featured (`/admin/settings/featured`), Navigation, Community (`/guestbook`), LibraryToday (`/admin`), OpsExtras (`/admin/settings/site`), Extras and ReaderPlus (a post). Baselined as the starting line. Skeletons and CoverArt stay unscripted (placeholders that flash for milliseconds; the editor's cover catalogue).
- Home featured on phones: the lead title no longer overflows or clips (the card's grid column and the title link were sized by a nowrap inline-flex anchor), and the next three picks show as the Mobile board's rail rows instead of disappearing.
- Settings → Featured on phones: the preview stacks, rows get 44px targets and up/down buttons replace drag handles (HTML5 drag does not work on touch).
- Parity harness: `--widths` (and `npm run parity:mobile`: 820, 390, 360) compares every screen with its board at those widths; baseline lines are scoped by width so desktop entries survive.
- Smoke: every key public page is checked at 390px for sideways overflow and for touch targets under 44px.

## 2026-11-02 — Cover catalogue review and six more animations

- Checked every catalogue animation in a browser: none renders blank or static; the only elements reaching past the frame are intended (scanner band, rays, hyperplane lines). Suggestions now match whole words (short terms such as "des", "ssr" or "syn" no longer hit "decides", "SSRF" or "syntax"), and every code-language hint points at an animation that exists (test added).
- New in Systems: **inode**, **mipmaps**, **double buffering**, **clock page replacement**, **linker**, **packet loss** (`motifs/systems-extra.tsx`).
- Fixed `formState.test.ts` fixtures for the `cover` field (typecheck was red on master) and added a cover round-trip test.

---

## 2026-11-02 — Performance: image pipeline, read-ahead, fonts, budget (P1)

- **Image pipeline (ADR-095):** uploads are decoded, measured and given AVIF and WebP copies at 480/960/1600 px plus a 24 px blur-up placeholder; the original's file name carries its size. Rendered images become `<picture>` (AVIF, then WebP, then the original) with `width`/`height`, `sizes` and lazy loading, so there is no layout shift and a phone fetches the 480 px copy. AVIF is encoded at speed 10 and `rav1e` is built at opt-level 3 even in release (14 s for a 1600 px upload in a debug build; measure in release). Deleting an upload removes its copies. Renderer version 4 re-renders stored posts once on start. A synthetic 2400×1500 JPEG of 425 KB is served to a phone as a 2.5 KB copy; real photographs shrink far less, so measure on real uploads.
- **Read-ahead:** past 70% of an article the next series part and the top related post are prefetched, skipped on Save-Data or a slow connection (`lib/readAhead.ts`).
- **Fonts:** `preconnect` to `fonts.gstatic.com`, and Inter gets a size-adjusted Arial fallback so text does not jump when the web font swaps in.
- **Checks:** `npm run perf` (LCP, CLS and script KB per page against `frontend/perf-budget.json`) and `npm run parity:shots` (board routes at 1440/820/390 in both themes against committed baselines) run as steps of the existing parity job, so they cost no extra build. The first run writes missing baselines; commit them from the job's output.
- **Measured on a local production build** (390 px viewport): Home LCP 0.7 s, CLS 0.003, 200 KB script; Writing LCP 0.5 s, **CLS 0.12 → 0.0035** (the publishing-activity heatmap rendered nothing until mount, pushing the list down 194 px; it now holds its space); Post LCP 0.8 s, CLS 0.001. `perf-budget.json` is set from these with headroom for a CI runner (CLS 0.01, scripts 240–250 KB). A weekly run on master rides the existing Monday schedule.
- Not done: view transitions (the route fade in `_motion.scss` already covers page changes and shared-element morphs have no board); font subsetting (Google's CSS already serves unicode-range subsets, and the Nerd Font icon files only load for private-use glyphs); screenshot baselines are written by the first CI run, because a baseline made here would differ from the runner's fonts and fail every run.

## 2026-11-02 — Content tools: tag cleanup, redirects, series templates, ideas lane, pins (C1)

- **Rename keeps the document.** The editor sends `previous_slug`; a changed slug now renames the row in place (before, it saved a second copy). The old address redirects 301 to the new one; Home's featured order follows the rename. Wiki pages and `home` keep their address.
- **Settings → Redirects** (board `ContentTools.dc.html`): list, add and remove rules; renames write their own. Loops and non-page addresses are refused. `proxy.ts` serves them as 301s.
- **Settings → Tags**: tags with counts, near-duplicate groups (case, hyphen, plural), merge/rename/delete, always previewed first. Merges rewrite every carrying document in one transaction and leave aliases; an old `?tag=` link gets a 301 to the surviving tag.
- **New series from template** (Library → Series → From template): tutorial in 5 parts, deep dive in 3, project log. Creates the series and one labelled, ordered, unpublished draft per part; a failure removes what it made.
- **Calendar ideas lane**: idea cards with topic and target date, drag onto a day to set the date, Start draft makes an unscheduled draft, and a cadence line ("last post 9 days ago · usual rhythm 7").
- **Pinned posts**: the first three of Home's featured list lead Writing (list and grid, page 1) with a pin mark; no new column, the featured list is the one record.
- Migrations 0062 `redirects`, 0063 `tag_aliases`, 0064 `content_ideas` (all additive). ADR-096. Tests: redirect/tag/cadence/template domain tests, `splitPinned`, `rewriteOldTags`, cadence labels, and repository tests for rename, chained renames and tag merges.

---

## 2026-11-02 — Ops extras: link checker, error tracking, monthly dependency PRs (X1)

- **Link checker rebuilt** (`infra/linkcheck.rs`, ADR-094): never fetches a loopback, private or link-local address (also after a redirect or through DNS), honours robots.txt, one request a second per host, five at once, 10 s timeout. A timeout, an unreachable host, a refused address and a 404 are now stored and shown as different things (migration 0071). Links are rechecked daily instead of weekly. A newly gone link rings the bell once per run.
- **Editor Checks** now list outbound links that are gone, silent or private (`POST /api/admin/links/check`, cached a day), and Content health gets a "did not answer" row. Board: `OpsExtras.dc.html`.
- **Error tracking** (migration 0072): server 5xx, handler panics and browser crashes (render boundary, `window.onerror`, unhandled rejections) are grouped by fingerprint with a count, listed under Settings → Site → Errors; a new group notifies once. Queries, emails and tokens are stripped before storage; no IP, cookie or user agent is kept.
- **Dependabot** now opens one grouped patch/minor PR a month per ecosystem and `dependabot-merge.yml` auto-merges it when checks pass; majors arrive separately. `audit.toml` is reviewed with it.

## 2026-11-02 — Cover animations, batch 4b: search, indexing and vectors

- 13 more `db`-family animations: inverted index, BM25, trie autocomplete, analysis pipeline, scatter-gather, edit distance, B-tree vs LSM, embedding space, HNSW, IVF, LSH, product quantization and cosine similarity (`motifs/search.tsx`, `motifs/vector.tsx`). Batch 4 totals 38.

## 2026-11-02 — Cover animations, batch 4a: databases and caching

- 25 new animations in the `db` family: storage engines (B-tree lookup and split, LSM compaction, WAL, MVCC, slotted page, buffer-pool clock, row vs column store, index vs scan), queries and transactions (planner, hash/nested-loop/merge join, isolation, deadlock, replication stream) and caching (LRU, LFU, cache-aside, write-through/back, invalidation, CDN, stampede, TTL). Shared shapes live in `motifs/parts.tsx`; `a-drain` and `a-flash` keyframes added to `_cover-art.scss`.

## 2026-11-02 — Cover animations batch 7: cloud, DevOps, microservices

- **34 parametric animations** (`lib/cover/catalogue/cloud.ts`, drawings in `components/cover/motifs/{cloud,devops,microservices}.tsx`, shared `flow.tsx`): cloud (VPC, IAM, queue, serverless, object store, load balancer, autoscaling, CDN, regions, pub/sub, storage tiers) under Distributed, DevOps (pipeline, containers, k8s scheduling, blue/green, canary, observability, IaC, GitOps, rolling update, branching, chaos) under Systems, microservices (mesh, circuit breaker, saga, event sourcing, gateway, backpressure, discovery, bulkhead, retry/backoff, CQRS, token bucket, strangler) under Distributed. Each is seed-driven, CSS-keyframe based and reads the shared palette.
- **`a-third` keyframe** in `_cover-art.scss`: visible for the first third of a cycle, so three states (circuit breaker closed/open/half-open) can take turns.
---

## 2026-11-02 — Cover animations, systems batch (batch 6)

- 42 parametric animations under Systems (`sys-*`): operating systems (scheduler, paging, page walk, interrupt, syscall, allocator, fork, deadlock, mutex, producer/consumer), architecture (pipeline, cache levels and sets, branch prediction, out-of-order, SIMD), hardware (logic gate, ALU, ripple-carry, SRAM, DRAM refresh, bus, CPU vs GPU), graphics (rasterisation, ray tracing, fragment shader, GPU pipeline), performance (flame graph, cache line, false sharing, traversal order, latency ladder), low-level (call stack, endianness, address space) and networking (TCP/TLS handshakes, congestion control, sliding window, DNS, HTTP multiplexing, routing).
- Own files so threads don't collide: `lib/cover/catalogue/systems.ts` and `components/cover/motifs/systems*.tsx`; one registration line each in `library.ts` and `motifs/index.ts`. Existing keyframes only; no new CSS.

---

## 2026-11-02 — Cover animations batch 8: web, patterns, idioms, tips

- **37 more animations** under Systems (`catalogue/web.ts`, `motifs/web.tsx`, `motifs/patterns.tsx`): web applications 12 (request lifecycle, SSR vs CSR, WebSocket, OAuth, JWT, session cookie, cache headers, HTTP/2, load balancer, GraphQL, CORS, rate limit), design patterns 8, idiomatic patterns 9 (memoize, lazy, batching, debounce, pool, zero-copy, COW, arena, SIMD), tips 8 (test pyramid, git branch/internals/rebase/bisect, TDD, feature flag, focus).
- **Six-slot sequences** (`a-leg-N`, `a-on-N`, `a-from-N`, `a-until-N`, `a-half-a/b` in `_cover-art.scss`, helpers in `motifs/slots.tsx`): one shared cycle split into six steps so a story (request, hop, response) plays in order, time-based, and rests on the finished picture when motion is reduced.

## 2026-11-02 — Cover animations: compilers (batch 5, part 1)

- **12 compiler animations** under Systems → "Compilers" (`lib/cover/catalogue/cs.ts`, drawn in `components/cover/motifs/compilers.tsx`): lexer, parser, constant folding, dead-code elimination, inlining, control-flow graph, register allocation (greedy graph colouring), instruction selection, mark-and-sweep GC, copying GC, JIT warm-up, compiler pipeline.
- **`motifs/script.tsx`**: scripted motion for covers that tell a sequence. Each element gets a CSS keyframe built from its own stops, all sharing one cycle, so the story stays in step; still pure CSS (time-based, stilled by reduced motion, paused off-screen). `choreograph` moves elements between successive arrangements (used by the sorts, heap and cache next). `motifs/shapes.ts` has the tree and graph layouts and walks (BFS, DFS, Dijkstra) the later groups reuse.

---

## 2026-11-02 — Per-article cover animations (batch 1, ADR-093)

- **`metadata.cover`** (`{motif, seed}`) picks an animation from the new catalogue (`lib/cover/`): 37 parametric animations in Rust (9), Distributed (9) and Security (19: stack/heap/integer overflow, format string, UAF, ROP, canary, disassembly, CFG, ARM vs x86 registers, debugger, symmetric vs asymmetric, hashing, XSS, SQLi, packet capture, scanner). Cards on Home, Writing and the featured lead draw it via `PostCover`; no choice falls back to the topic's own animation.
- **Editor → Document → "Cover animation"** (`CoverSelector`): with an AI provider it reads the article and proposes one (accept or regenerate); without one, the author picks from content-ranked suggestions (Shuffle re-rolls) or the whole catalogue (search + group filter). The answer is validated by `parseCover`, so only a catalogue id and an integer seed can reach a page.
- **Publish checklist** notes "Using the topic's cover animation" (a note, not an error) with a "choose" action.
- Board `CoverArt.dc.html`. Plan and remaining groups: `docs/redesign/COVER-CATALOGUE.md`.

---

## 2026-11-02 — Browser-only reading features (V1)

- **Continue reading** (5.1) was already on Home (`ContinueStrip`): finished posts (≥90%) drop out and a deleted post never appears, so nothing was added.
- **Your reading time** (`lib/readingPace.ts`, `useReadingPace`, `post/PersonalReadingTime.tsx`): the reader's pace is timed from scroll progress (idle gaps over 45s, jumps and scrolling back are not counted) and, after three reads, the post meta line adds "~N min for you" beside the stock estimate. Samples live in `localStorage` (`folio-pace`), never leave the browser, and "Clear history" forgets them.
- **Listen** (`lib/readAloud.ts`, `post/useReadAloud.ts`, `post/ListenPanel.tsx`): read-aloud with `speechSynthesis` from a headphones button in the reading pill: play/pause, speed, previous/next paragraph, the paragraph being read tinted and kept in view. Code blocks are replaced by "Code block omitted", inline code is read as "code", footnote marks and the notes list are silent. Playback stops when the page is left; the button is hidden where the browser has no speech. Board: two new sections in `ReaderPlus.dc.html`.

---

## 2026-11-02 — Reader page: the reading pill stays closed and is bigger

- The reading pill on post pages starts closed on every screen. It used to open by itself on desktop and fold only on
  phones; that phone-only effect is gone.
- The pill is 54 px (was 46) with a 22 px icon, and its tool buttons 34 px (was 30). The contents rail and the phone
  "next part" bar now leave 80 px at the bottom (was 72) so neither sits under it. Recorded as a deviation from the
  Post board in `docs/redesign/IMPLEMENTATION.md`.

## 2026-11-02 — Fix: a manual deploy never recreated the gateway or noticed added migrations

- `deploy/deploy-manual.sh` moves the checkout to the new commit before it runs `deploy/deploy.sh`, and `deploy.sh`
  took its "what was running" baseline from the checkout's `HEAD`, which was then the new commit. So a Caddyfile
  change was never seen (the gateway kept its old config: the new `/feed.atom` route answered 500 until I recreated
  Caddy by hand), and `roll_back` compared migrations between identical commits.
- The second half was the dangerous one: an unhealthy release that had added a migration would have been rolled back
  automatically onto an older backend that refuses to start against a newer schema.
- `deploy.sh` now takes the baseline from the revision label of the running backend image, falling back to `HEAD` when
  there is no label or it isn't a commit in this checkout. The CI path is unchanged (there the checkout still is the
  running commit). Checked against a throwaway repo that reproduces a manual deploy.

## 2026-11-02 — deploy-manual trims the Docker build cache itself

- `deploy/deploy-manual.sh` now runs `docker builder prune --keep-storage 4GB` after a deploy that succeeded and logs
  the free space before and after. Each from-scratch build added about 10 GB of layer cache, and the 38 GB VM went from
  20 GB free to 8 GB after two deploys, which I had been trimming by hand.
- Only cache is pruned, never images, so the previous release stays for `just rollback`. A failed trim is logged and
  ignored; it can't fail a deploy that already worked. `BUILD_CACHE_KEEP` overrides the 4GB.

## 2026-11-02 — Tab title audit and route-title test

- **Every route's tab title audited**: pages without their own title inherit the root layout default (the brand, "Genuine's blog"); client-side state pages use `pageTitle()`. `titleTemplate()` now builds the root config, and `lib/pageTitle.test.ts` fails if a title hardcodes the hostname or a state page stops using `pageTitle`.

## 2026-11-02 — Runnable Rust is on nightly, refreshed daily

- Rust blocks now compile with `rustlang/rust:nightly-slim` (was `rust:1.89-slim`), so a post can show
  `#![feature(...)]` code. Checked under the sandbox's own restrictions (read-only root, no network, uid 65534,
  512 MB): `rustc 1.101.0-nightly` accepted a nightly-only feature gate and ran the program. The image is also
  much smaller than the stable one (331 MB against 1.2 GB).
- It stays current because `deploy/deploy.sh` re-pulls the sandbox images on every deploy. The existing nightly timer
  (`ops/sandbox-images.timer`, 03:30) would make that daily between deploys, but it is **not installed** on the
  production VM (installing a systemd unit needs sudo and the owner's approval). The runner starts containers with
  `--pull never`, so a host-side pull is the only way a new nightly lands. Nightly can change or drop an unstable feature, so a post that must not drift can pin a dated tag
  with `RUNNER_IMAGE_RUST` (see `docs/RUNNABLE-CODE.md`).
- The official `rust` image no longer publishes nightly tags; `rustlang/rust` is the Rust project's repository for
  them.
- Verified in production before this change: Python, shell, JavaScript, Go and stable Rust run; a request to the
  internet fails; code runs as uid 65534 and cannot write outside `/tmp`.

## 2026-11-02 — Fix: the runner's docker-proxy crash-looped in production

- The socket proxy (N1) was set `read_only: true`, but its entrypoint renders `haproxy.cfg` from a template in the same
  directory on every start, so it exited at once and restarted forever. The runner talks to Docker only through it, so
  **Run was down** in production while the runner container still reported healthy and the deploy's smoke test passed
  (it checks the site, not the sandbox).
- Reproduced locally with Docker, and checked the alternatives: a tmpfs over the config directory hides the template
  and fails too. The fix is a writable filesystem with `cap_drop: [ALL]` and `no-new-privileges`. Checked through the
  proxy: containers and images are allowed; starting an exec, builds, volumes, networks, swarm and info answer 403.
- Not yet covered: a post-deploy check that the sandbox itself works, which would have caught this.

## 2026-11-02 — Housekeeping: one quality-gate recipe, a complete recipe table

- Removed `just check`, an older, weaker subset of `just ci-local` (same fmt, clippy and tests, minus the workspace and
  WASM clippy, migration safety, lint, typecheck and build). The README, INDEX, ROADMAP and BUILD-STATE point at
  `just ci-local`.
- The README's recipe table now lists `ci-local`, `deploy-manual` and `rollback`.
- No two recipes had the same name or body; `deploy-manual` and `rollback` are the manual path while GitHub Actions
  can't start jobs (account billing).

## 2026-11-02 — Community: guestbook and reactions (K1)

- **Analytics:** Readers' "Reactions and comments" panel and each post's performance panel now count likes, useful, clear and made-me-think separately (`engagement.reactions`, `reactions`); before, every kind counted as a like.
- **`/guestbook`** (board `Community.dc.html`): a short form (name, optional email never shown, note) and the approved notes. Notes wait for the owner at **`/admin/guestbook`** (Show / Delete), each new one rings the bell; honeypot and a three-per-ten-minutes limit keep bots out. Migration 0074, ADR-092.
- **Reactions:** beside the like, a reader picks one of Useful / Clear / Made me think; counts only. No schema change: the API allow-list grew, and a pick replaces the previous one.

## 2026-11-02 — Reader polish (U3)

- **Image viewer** (`lib/imageLightbox.ts`, `lib/lightboxMath.ts`): replaces the one-picture overlay. ←/→ or a sideways swipe move between the article's pictures, pinch / wheel / `+` `-` / double tap zoom, drag pans when zoomed, caption from the figure (else alt text), counter, Esc closes and focus returns to the picture; focus is trapped while open. Captions are set as text, not parsed as HTML (the old overlay interpolated `alt` into `innerHTML`). Pictures are keyboard-openable.
- **Series up next**: the end-of-post card now says "Up next · Part 3 of 3 · 6 min"; on phones a slim bar above the reading pill (`series/PartStepper.tsx`) shows the same and steps aside when the end card is on screen. Edge swipe (`lib/swipe.ts`) changes part; the bar is its visible hint (shown once, dropped under reduced motion) and its non-gesture fallback.
- **Selection toolbar**: a "Define" button appears when the selection is exactly a glossary term and opens its definition beside the bubble (`termForSelection`, glossary now loaded once in `lib/glossary.ts`).
- **Ambient reading**: a switch in the Aa panel dims header, rails and pill to 30%, 8% while scrolling down (`lib/scrollDirection.ts`), back on scroll up, hover or focus; off under high contrast, not offered in Zen. Stored as `ambient` in `readingPrefs`, applied before paint.
- **Hovercards on touch**: a tap opens a footnote or glossary card and a tap elsewhere or Esc closes it (`lib/noteHovercards.ts`, `GlossaryTerms`); Esc now also dismisses hover/focus footnote cards.
- Board: `ReaderPlus.dc.html` gains the selection toolbar, up-next bar, image viewer and ambient sections.
- Already shipped, so unchanged: text size (4 steps) and line spacing (3 steps) in the Aa panel, remembered per device. Not built: the quote card (image export); the plan lists it, no board draws it.

## 2026-11-02 — Timer in the tab title, custom accent colour (V2)

- **Tab title** (`lib/tabTitle.ts`): while the focus timer runs the title reads `18:42 · Focus — <page title>`; it keeps the prefix across route changes and restores the page's exact title on stop or finish. Driven by the store's clock-based remaining time.
- **Custom accent** (`lib/accentCustom.ts`, Appearance popover): a colour-wheel swatch opens the hex field; the pick is adjusted per mode until it clears 4.5:1 on every built-in theme and the ratios are shown. Stored for the session like the presets, tints follow `--acc`, and a topic page keeps its fixed colour (presets still outrank it, as before).

## 2026-11-02 — Accessibility package (Q1)

- **Axe is blocking in CI.** Ran the full stack locally and fixed everything it flagged on 14 pages: header tag-count text and the post rails were too faint (opacity), the search button, admin avatar, graph zoom and post covers named themselves with text that did not match what is shown, status dots lacked a role, sideways-scrolling code blocks could not be focused, code line numbers were too faint, and the ghost numerals on wiki cards are now generated content. The smoke step lost `continue-on-error` (it also could not start on master: `PHONE_PAGES` was used before its declaration, now fixed; the 44px touch-target checks report as `warn` because the boards' own controls are 34px, until a board change settles it); axe runs after entrance animations settle.
- **Appearance popover** is capped to the window height and scrolls inside (it overflowed short windows after Comfort grew).
- **RTL groundwork:** `<html dir>` derives from the site language (`lib/direction.ts`); `scripts/check-logical-css.py` fails CI when a change adds `left/right`-style properties to the stylesheets (opt out per line with `// physical: why`). Existing files convert as they are touched.
- **Microcopy:** `docs/VOICE.md` voice guide; admin errors now say "Couldn't … Try again.".
- **Readable font** switch in Appearance → Comfort: self-hosted Atkinson Hyperlegible with slightly wider letter and word spacing, applied before first paint (`data-readable`, `styles/_a11y.scss`). Code stays monospace.
- **Print** rules for the shared chrome (`styles/_print.scss`): header, footer and companion hidden, link URLs shown, no page breaks inside code, figures and tables.
- **Smoke test** now runs axe on Home, Writing, Wiki, TIL, Changelog, Glossary, Topics, Discover, Graph, Status, Newsletter, sign-in, a post, and Home under high contrast + readable font; plus a skip-link keyboard check. Still non-blocking in CI until it has run green once.

## 2026-11-02 — Share images for every route and quote cards (E1)

- Series, topic pages and the site (the default for every route without its own) now carry a 1200x630 `og:image`/`twitter:image` from `/social/series/<slug>`, `/social/topic/<key>` and `/social/home`, drawn by the same `SocialCardArt` as posts. Each link carries a hash of what the card draws from, so it is cached for good and changes only when the content does.
- The card fonts and `ImageResponse` setup moved into `lib/socialImage.tsx`, shared by every card route.
- Selection bubble "Share quote" opens a quote card (`/social/<slug>/quote?q=`, Quote layout, topic colour) with Download PNG and Copy link (text-fragment permalink); quotes over 280 characters cut at a word boundary with an ellipsis (`truncateQuote`). It replaces the old copy-text fallback.

## 2026-11-02 — Runner daily run budget (N1)

- **`RUNNER_DAILY_RUNS`** (default 500): the runner refuses with 429 after that many runs per UTC day, a backstop behind the API's per-IP limits. 
- **`docker-proxy` service** (compose profile `runner`): the only container with the socket, passing container and image-inspect calls; the runner uses `DOCKER_HOST` and no longer needs `DOCKER_GID`.
- **Nightly sandbox image pull** (`ops/sandbox-images.timer`, `deploy/pull-sandbox-images.sh`) and a **per-reader daily run quota** (100/day) in `api/run.rs`.

## 2026-11-02 — Choose and order the featured articles on Home

## 2026-11-02 — Settings → Security screen (S1)

- New board `docs/redesign/Security.dc.html` and the screen `/admin/settings/security`: the audit log (filter by sign-ins, changes, deletes; older pages), rate-limit refusals, blocked clients and locked sign-ins with Release, and CSP reports. Reuses the Settings frame; a Security row joins the Services group. `lib/security.ts` has the client and its tested row formatting.
- Parity: `parity:legacy` is clean; the browser run needs the Docker stack and was not run in the cloud session, so the Security board is listed in `frontend/parity/screens.mjs` for the next `just parity`.

## 2026-11-02 — Audit log, rate-limit dashboard, proxy trust fix, CSP sink (S1)

- **Audit log** (`infra/audit.rs`, migration 0067 `audit_events`): one middleware records sign-ins and every successful admin change with the route, path, status and a hashed address; append-only (database trigger) and read through `GET /api/admin/security/audit` with action/actor/before filters. ADR-090.
- **Client address fix**: `X-Forwarded-For` is trusted only when the connection comes from the private network, resolved once into `x-client-ip`; direct callers can no longer spoof the rate-limit key. ADR-090.
- **Rate-limit dashboard API**: refusals per route group, who is blocked now (hashed) and who is locked out of sign-in, with `POST /api/admin/security/release`.
- **CSP report sink** stores deduplicated violations (migration 0068 `csp_violations`), rate-limited and capped; `GET /api/admin/security/csp`. Backend also sends `Permissions-Policy`. ADR-091.
- The admin screen for these views needs a board first; only the API is built.

## 2026-11-02 — Public status page, uptime probe, deploy history (R2)

- **`/status`** (board `Status.dc.html`): 30/90-day uptime, a 90-day strip, deploy history, incidents and backup health, with down and no-recent-check states. Public, so only a 7-character sha, times and outcomes.
- **`scripts/probe.sh`** (cron, every minute) checks the home page and `/healthz` from the VM and posts to `/api/ops/probes`; undeliverable checks queue and go out later so an outage the API could not hear about is still recorded. Two failures in a row open an incident and a notification; the next success closes it.
- **`deploy/deploy.sh`** now runs a post-deploy smoke test (health, home, newest post) that fails the deploy and rolls back, reports each outcome to `/api/ops/deploys`, and records the replaced release in `backups/previous-release`. `just deploy-rollback` is now `just rollback` and reads that file instead of guessing from image ages; `deploy-manual.sh`'s own smoke test is gone.
- Migrations 0045 `uptime_probes`, 0046 `deploys`, 0047 `incidents`. ADR-089.

---

## 2026-11-02 — Runnable code is enabled in production

- The sandbox (ADR-080, `docs/RUNNABLE-CODE.md`) was built but off. It is now on for the production VM: the three
  `.env` settings are added, the runner image is built there, the runner service is healthy on its internal
  no-internet network, and the Rust, Python, JavaScript, Go and shell images are pulled.
- Verified from outside: `POST /api/run` moved from 503 "isn't set up" to a normal 404 for an unknown page.
  A real Run click on a published block has not been exercised in production.
- `docs/DEPLOY.md` now says how to check it and how to work on it without VM access.


- **Ordered list** (`site_settings.home_featured`, `domain::FeaturedPosts`, migration 0060 seeds it from the old `metadata.featured` pins newest first): the first slug fills Home's lead card, the next three the side; fewer than four published picks are filled with the newest posts (`featuredSlots` in `lib/home.ts`). The old metadata key is no longer read or written.
- **API**: public `GET /api/featured`; `PUT /api/admin/featured` replaces the order, `PUT /api/admin/featured/{slug}` flips one article. The admin document read returns `featured` and the save accepts it, so the editor's "Feature on home" switch and Settings never disagree.
- **Settings → Featured** (`Featured.dc.html` board): drag or arrow-key reorder, remove, typeahead to add, slot names (Lead, Side 1-3, Spare) and a live preview of the Home row.
- Tests: list validation and toggle (Rust), `featuredSlots`/`featuredRow`, `moveEntry`, `slotName` (Vitest).

---


## 2026-11-02 — Reader layout controls moved out of the post header

- The panel toggles (⌘B, ⌥⌘B unchanged) and the Narrow/Standard/Wide switch left the post meta row, which was a distraction beside "min read ♥". Width was already in the Aa panel; the panel toggles are now its "Panels" row. Deleted `WidthSeg` and the header-only CSS; `Post.dc.html` board updated to match.

## 2026-11-02 — Editor zen centred on the screen

- Zen's writing column was ~38px off-centre: the activity bar took 44px on the left and the document padding was 96/64. Zen now mirrors both (44px canvas margin on the right, symmetric padding), so left and right gaps match at desktop and tablet widths. The reader's zen centres the text+notes pair by design (Zen board) and is unchanged.


## 2026-11-02 — What-changed diff and public changelog

- Each change note can now "Show changes": a paragraph diff (word-level inside edited paragraphs) between the note's kept revisions, with a flag on paragraphs the reader highlighted. Notes pin their revisions (migration 0050) so pruning cannot remove them; older notes have no button. ADR-087.
- New public `/changelog` page (topic filter, Load older), `GET /api/changes`, and `/changelog.xml` feed, listed on the Feeds page; unpublished posts drop out. Migration 0051 indexes the feed.
- Board: ReaderPlus gained the diff panel and the Changelog section.

---

## 2026-11-02 — Reading companion: a movable pill with AI helpers

- The reading pill drags (or ←/→) between the two bottom corners and remembers where; the right rail now stops short of it like the left (`useDock`, `lib/companion/dock.ts`).
- New Companion panel on the pill: progress and time left, section jump, ask about the post, TL;DR so far, explain a selection, define glossary terms, highlight and note, listen, focus timer, next in series (`components/companion/`, `docs/COMPANION.md`).
- New public `POST /api/ai/companion` streams answers (NDJSON) from the post's own text with `[§ section]` citations; `GET` reports off, ready or paused. Opt-in per Settings → AI ("Reading companion"), bounded by the monthly cap and per-IP limits (ADR-088).
- `infra::ai::stream` adds streamed completions beside `complete`.

---

## 2026-11-02 — Post performance view (plan 3.2, package A2)

- **Drilldown** (`components/admin/analytics/PostPerformancePanel.tsx`): a post row in Analytics → Top content now opens a panel above the table with readers, read-through (share of measured views that reached the end), median time on the page against the reading estimate, a readers-per-day chart, the depth distribution (0/25/50/75/100), referrer classes and hosts, and subscribers confirmed in the 24 hours after publishing. Board: `docs/redesign/AnalyticsPost.html`. Other rows (Home, Writing) stay links; the panel carries "Open post".
- **API** `GET /api/admin/analytics/posts/{slug}?range=&include_demo=`; queries in `infra/analytics_repo.rs` (`post_totals`, `post_readers_by_step`, `post_referrers`, `subscribers_confirmed_between`) on the `AnalyticsRepository` port. Demo rows (`is_demo`) are excluded unless the panel's switch asks for them.
- **Privacy**: visitors stay daily salted hashes, so "readers" are daily-unique and nothing follows a person across days; referrers under 3 visits are hidden (`domain::visible_referrers`).
- No migration: the existing `page_views (path, occurred_at)` index serves the queries; revisit once measured on the real table.

---

## 2026-11-02 — Scheduling and draft links finished (package A1)

- **Late publish is flagged.** The scheduled-publish worker compares the slot with the moment it publishes; more than 5 minutes late raises a `scheduled_published_late` notification ("Published 2 h late: the server missed its slot") instead of "Published on schedule". The post still publishes on the next tick. Publishing stays at-most-once: the update is guarded by `status = 'scheduled' and scheduled_at = $2`, so a restart or second tick that loses the race does nothing and the newsletter is queued only by the tick that won.
- **Unschedule** (Calendar day card) returns a scheduled post to draft in one click; the card names the zone times are shown in (the browser's). Drag-to-reschedule and Publish now already existed. A site-level time zone setting is not built.
- **Review links**: a revoked or expired link now answers `GET /api/review/{token}` with the same 404 as an unknown token (the reviewer page shows one "That link doesn't work" screen; the old expired/revoked payload is gone). Reviewer responses carry `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow` (test in `api/reviews.rs`), `/r/[token]` the same via `next.config.mjs`. Opening a link is rate limited per client (60/min).
- **Token no longer written to `request_logs`**: `/api/review/*` is skipped by the request-log middleware, which had been storing the bearer token from the path.
- **Views count** per link (migration 0053, `review_links.views`), shown in the owner's link card. **Expiry reminder** (migration 0054, `expiry_reminded_at`): one `review_link_expiring` notification when an open link has under a day left; the claim is a single `update ... returning`, so it fires once.
- Decision: a link keeps working after its post is published (reviewers may still comment) until it expires or is revoked; deleting the post removes it (cascade).
- Token compare audit: the token is a random v4 UUID (122 bits) matched by an indexed equality lookup in Postgres, with no application-side string comparison to time.
- Not done: the reviewer-side board (needs design), site time zone setting.

## 2026-11-02 — Navigation and palette (package U2)

- New Navigation board (`docs/redesign/Navigation.dc.html`): breadcrumb trail, the palette's "On this page" group, the shortcut tooltip and the per-page sheet.
- Header crumb is a trail (`lib/breadcrumbs.ts`): area, then a post's topic and series as links, then the page. Pages pass `trail` to `HeaderPlace`.
- ⌘K gains "On this page": the headings of the post or wiki page being read; Enter scrolls and focuses the heading. Pages read are recorded, so they head "Recent" even when not opened from the palette.
- `?` lists the current page's own keys first (reading, editor, graph) and the owner's `E` only where there is something to edit; a test checks no two keys on a page share a job.
- `Tip` component and `tipText` build tooltips from `SHORTCUT_HINTS` so the shown key cannot drift from `lib/shortcuts.ts`; the header's theme and edit buttons use them. Tooltip delay is 400 ms.
- Scroll memory (`ScrollMemory`, `lib/scrollMemory.ts`): Back and Forward return to the remembered offset, waiting for client-loaded lists to grow tall enough; new visits and `#heading` links are untouched.
- `useUrlState` (`lib/urlState.ts`): filter state in the query string, invalid values ignored. Not yet adopted by Writing, Library, Search, Graph and Calendar; each owner switches over in its own package.

## 2026-11-02 — Editor: paste a URL over selected text to link it

- Selecting text and pasting a single http(s) URL makes the selection a link instead of replacing it (not inside code).

## 2026-11-02 — Editor: typewriter mode

- ⌘K → "Toggle typewriter mode": the caret line stays centred on the page (smooth scroll, instant under reduced motion) and the other blocks fade. Remembered in localStorage. Also swaps the word-goal tooltip's native `title` for `data-tip` (the native-controls test caught it).

## 2026-11-02 — Editor: writing-quality checks

- The Checks tab (and its status bar count) now also notes: title over 70 characters, paragraphs over 150 words, sentences over 45 words, long posts with no headings, link text like "here", and warns on `http://` links. Computed from the editor document, no new input.

## 2026-11-02 — Editor: word goal

- A per-document word goal (Document tab, stored as `metadata.goal`, no migration): the status bar shows `412 / 1,500 words` with a thin progress bar that turns green when met. Empty means no goal.

## 2026-11-02 — Editor: paste or drop images straight into the page

- Pasting or dropping image files on the canvas uploads them in place: a progress bar holds the spot (it follows edits around it) and becomes the image on completion; refused or failed files toast the reason. Alt text stays empty so the Checks tab asks for it. Before, images only went in through the Media dialog.

## 2026-11-02 — Grammar check: no false warnings around inline code

- Inline code and inline raw/math spans are now replaced by the noun `thing` in the text sent to harper (adjacent spans collapse to one), instead of being deleted, which left "Use  to run it" and made harper flag a double space and a missing object. Footnote references and images are removed together with the space before them. Issues overlapping a placeholder, and non-spelling issues on the word next to one (a/an, agreement, capitalisation), are dropped in `grammarMap.ts`; misspellings next to code are still shown.
- Backend builds the curated lint group once (`OnceLock`) instead of per request.
- Spike: harper-core 3 has a Markdown parser but does not know wikilinks, directives, math or footnotes, so the WYSIWYG tab keeps extracting prose from the editor tree (ADR-084 accepted). Still open under H1: WASM move, personal dictionary, per-rule switches, ignore-once.

## 2026-11-02 — Admin analytics charts animate everywhere

- KPI sparklines, row sparklines and the Server line charts wipe in (clip-path, time-based); bar tracks, disk bar and request bars grow in and ease to new values; the visitors area fades in. Charts re-key on range change so the draw replays. Every KPI figure counts up (`CountUp`), not just Page views. Reduced motion is covered by the global `_motion.scss` rule.

## 2026-11-02 — Grammar check: personal dictionary, rule switches, ignore

- Migrations 0058 `grammar_dictionary` (seeded with the stack's names) and 0059 `grammar_disabled_rules`. Endpoints: `GET /admin/grammar/settings`, `POST /admin/grammar/words`, `DELETE /admin/grammar/words/{word}`, `PUT /admin/grammar/rules/{rule}`. A check now includes the owner's words plus every topic and tag name, and skips switched-off rules; each issue carries harper's rule name.
- The lint group is rebuilt only when the word list changes; the document is tokenized with the same merged dictionary (otherwise harper flags added words anyway).
- Style-kind lints (Oxford comma, "config" → "configuration") are dropped: taste, and they fired on technical prose.
- Editor popover: Ignore (remembered in this browser per rule + words + sentence, so it returns once the sentence is edited), Add to dictionary (spelling), Turn off this rule.
- Corpus: `backend/tests/grammar_corpus/embeds.txt` (58 correct sentences with code spans at start, middle, end, adjacent, after articles) must give zero issues; the fixture article gives only one genuine hit (a British spelling).
- Not done: WASM move (no wasm target in the build environment to measure bundle size and speed; backend path is cached), a Checks list UI to re-enable rules (the editor strip belongs to U4; `adminGrammarSettings` and `adminGrammarSetRule` in `lib/admin/client.ts` are ready), and the false-positive rate on the owner's real posts (they live in the production database).

## 2026-11-02 — Editor menus stay clear of the active block

- `Popover` takes `keepClear`: the slash and `[[` menus open past the edge of the block being typed in (a code block, callout) instead of over its next lines, flipping above when there's no room below, and capping `max-height` to the space left when neither side fits.

## 2026-11-02 — Library: undo and shift-select (part of package U5)

- Publish, schedule and move-to-draft in the Library (single, bulk and board drags) now show an Undo toast that restores each document's previous status and schedule. Delete has no Undo: the server hard-deletes, so it keeps its confirm dialog.
- Library "Today" panel (scheduled today, stale drafts, oldest draft to finish) and named saved views (stored in the browser, up to 8) drawn first in `docs/redesign/LibraryToday.dc.html`. Saved views stay per-browser, so no migration was needed.
- Shift-click on a row checkbox selects the range from the last clicked row (`rangeBetween` in `lib/library.ts`, tested).

## 2026-11-02 — UI base layer (package U1)

- New Skeletons board (`docs/redesign/Skeletons.dc.html`) and `components/ui/Skeleton.tsx` (list, article, table), shown by `loading.tsx` on the root, writing, topics, series, wiki, TIL and admin routes, so navigation no longer leaves a blank page. `.k-sk` is the board's `.sk`.
- `showUndoToast` in `lib/toast.ts`: one shape for reversible actions; a failed undo says so.
- `RouteFocus` moves focus to `<main>` after a client-side navigation.
- Smoke script gains axe checks (serious and critical violations on Home, Writing, Wiki) and a focus-after-navigation check; still non-blocking in CI.

## 2026-11-02 — VPS CPU tile showed JSX source

- Admin Server analytics: the VPS CPU KPI built its value as a template string containing `<CountUp …/>`, so the tile printed the markup (with a stray `$`). It is now real JSX. Memory, Load and Requests tiles were checked and are plain strings. `ServerKpis` has a render test.

## 2026-11-02 — Writing renamed to Articles

- Every visible "Writing" / "All writing" label is now "Articles" / "All articles" (nav, header tab, crumb, heading, footer, palette, shortcuts, page titles, meta descriptions, analytics, boards). Routes stay `/writing` so existing links keep working; "Writing goals" (author tool) is unchanged.

## 2026-11-02 — CI path filters

- `changes` job now runs on pushes and PRs and outputs backend, frontend, parity and lockfile flags; the backend job runs only for `backend/**`, the frontend job for `frontend/**`, `backend/src/api/**` or boards, parity only on UI PRs. Unknown base commits run everything.
- `cargo audit` moved to its own `audit` job: weekly (Monday cron) and when `Cargo.lock` changes, no longer on every backend run.
- Deploy treats path-skipped jobs as passed, so a frontend-only master commit still ships; failures and cancellations still block it.
- New always-running `CI result` job is the single check to require, so skipped jobs never block a merge.
- `just ci-local` mirrors the CI checks (migrations, fmt, clippy, tests, lint, types, build) for use before pushing.

## 2026-11-02 — Backups with a restore check (ADR-085)

- `scripts/backup.sh` keeps 14 nightly and 8 weekly dumps, detects a failed `pg_dump`, and reports each run to the app; new `scripts/restore-check.sh` (`just backup-check`) restores a dump into a throwaway `restore-check` compose container and reports pass or fail.
- Migration 0042 `backup_runs`; `POST /api/ops/backups` and `.../{id}/restore-check` (guarded by `OPS_TOKEN`), `GET /api/admin/backups`; notifications for a failed dump, a failed restore and a slow dump.
- Settings → Profile and SEO shows a one-line backup status. Why: a dump nobody has restored is a hope, not a backup.

## 2026-11-02 — Related posts from vectors

- `GET /api/content/{slug}` now fills `related` with the posts nearest in embedding space (centroid of each post's chunks, as on /discover), then tag matches for any remaining slots; a post with no embedding gets tag matches only. Each item carries a `reason` ("same series", "shares 3 links", "close in meaning", "tagged #rust"). Pure ranking and wording live in `domain::related`; never suggests itself, a draft, a TIL or a page. Computed per request, no migration or cache table (a few dozen posts; revisit at thousands).
- Post page: a "Keep reading" row under the end bar, and the right-rail Related cards show the reason. The old tag-only `get_related_posts` query is gone.

---

## 2026-11-02 — Graph extras restored on anneal's page

- Added back, as quiet extras around anneal's layout: the minimap (bottom-right of the canvas), zoom percentage, full screen, Labels and Clusters toggles in the control bar, a View panel (Reach 1/2/3 hops, Labels for every page, Hide pages I've read), From/To pickers under "Pick two pages", a Shapes legend, "What looks off" under the selected page, and on a phone a Panel drawer for the left column and a bottom sheet for the selected page.
- Reach replaces the fixed one-hop recession: a selection keeps its neighbourhood bright out to the chosen hops (default 1, as anneal). `neighbourhood` and `looksOff` are restored with tests.

---

## 2026-11-02 — Theme preview on the Themes board

- **Live preview** (`components/appearance/ThemePreview.tsx`, Themes board `.pvw`): Settings → Appearance now draws a sample post in the default theme being chosen, with a Dark/Light switch and an accent row to try. The theme attributes sit on the preview element, so `_tokens.scss` scopes the accent presets and `--acc-bg` to `.pvw` as well as `<html>`; nothing on the page you are editing changes. Mode and accent here are try-outs; only the default theme is saved.
- **Parity**: the Themes board is now measured across two pages (the reader's popover on `/`, the preview on Settings → Appearance) by a new `goto` step in `parity/run.mjs`. Missing board classes 41 → 0; the remaining deviations are first-match noise (`.ly-pn`, `.sm`, `.ln`) and are baselined.

## 2026-11-02 — Header clock, focus timer and accent tints from anneal

- **Clock and focus timer** replace the old navbar widgets. `lib/focusTimer.ts` is anneal's `focusStore` (pomodoro with a long break after four sessions, countdown, stopwatch; clock-based so a throttled tab catches up; optional two-note chime). `HeaderClock` shows the time over the short date; `HeaderTimer` is the ring/time/reset pill with anneal's card (mode, lengths, chime, session summary) under the time. Lengths and chime persist in this browser (`genuine:focus.cfg`); nothing goes to the server.
- **Countdown widget removed** (the timer's Timer mode is the countdown); the field is dropped from `HeaderWidgets` in the API and Settings → Navigation. Clock and timer now default on, as in anneal.
- **Accent tints**: `--acc-bg` and the new `--sel` come from one rule (14%/7% dark, 11%/6% light, `color-mix` in oklab) on `:root` and `[data-topic]`, so a topic page tints with its own colour. The old `--acc-border` token and the topic-specific 9%/28% overrides are deleted; borders use anneal's inline 38% mix. `--sel` was used by the editor and code highlights but never defined.
- **Accent presets** are anneal's nine (red, teal, orange, blue, purple, yellow, copper, rose, sky) with its exact dark and light values, replacing violet and gold.

---

## 2026-11-02 — Improvement plan

- **Planning only**: `docs/IMPROVEMENT-PLAN.md` plans the next wave (discovery, author tools, reliability, reading, reach, UI/UX, the Harper false-positive fix) with a recommended sequence; ADR 081-084 added as proposed. Nothing built.

## 2026-11-02 — Deploying without CI

- **`docs/redesign/STATUS.md` refreshed** from the re-measured baseline (28 boards compared, 1,821 deviations in dark); the Themes board is recorded as a missing feature (theme editor with live preview).
- **Parity harness covers the Notifications and Themes boards** (the app side opens the bell panel and the Appearance popover; a missing control is itself a deviation). Baselined at 63 and 368 lines. Extras and ReaderPlus are the boards still not scripted.
- **CI costs less**: markdown-only pushes and PRs skip CI, and the parity job (backend and frontend builds plus a browser, the most expensive job) runs only on pull requests that touch `frontend/`, `backend/`, `docs/redesign/` or the workflow, via a `changes` job. Master merges are not re-measured by parity, which only reports.
- **`deploy/deploy-manual.sh`** (`just deploy-manual`, `just deploy-rollback`) builds master's images on the VM and deploys them through the existing `deploy/deploy.sh` (new `FOLIO_SKIP_PULL=1`), with a smoke test and a one-step rollback. `deploy.sh` now also keeps the replaced release's images so a rollback has something to start. Why: Actions was blocked by a billing limit, and the owner needs a way to ship that does not depend on it.

---

## 2026-11-02 — Runnable code blocks in a Docker sandbox

- A code fence marked `run="true"` gets a **▶ Run** button (Extras board) that shows the program's status line and output under the block, streamed as it prints, with **■ Stop**. Rust, Python, JavaScript, Go and shell. The editor's Block tab and block header have the switch (only for those languages); the flag round-trips through Markdown.
- **Runner service** (`backend/crates/runner`, own image and `runner` compose profile): the only holder of the Docker socket. One container per run with no network, read-only root, all capabilities dropped, default seccomp, non-root, and memory, CPU, pids, time and output limits; at most two at once. The API (`POST /api/run`) runs only the published source of the numbered block, rate-limited per IP and site-wide.
- Deploy: `runner` image built and pushed by CI; `deploy.sh` starts it and pulls sandbox images in the background when `COMPOSE_PROFILES=runner` is in `.env`; Caddy flushes `/api/run`. CI runs the sandbox tests against real containers.
- Docs: ADR-080, [RUNNABLE-CODE.md](RUNNABLE-CODE.md) (design, threat model, what is not built), DEPLOY.md setup steps.

---

## 2026-11-02 — Search index carries series and headings; tag input suggests

- **`GET /api/search/index`** documents now include `series` (name) and `headings` (h2/h3 text, parsed from the stored HTML on a blocking thread). ⌘K's typeahead ranks them with the tags, so a section or series is found by name.
- **The editor's tag field** is a `<Typeahead>` over the known tags not yet used; Enter, a click or a comma still adds a chip, Tab completes.

## 2026-11-02 — Master CI green again, every merge gets a run

- **CI concurrency**: master commits each get their own run group. One shared group let a new merge replace the queued run behind the running one, so with merges minutes apart nearly every master run was cancelled before it started and nothing deployed. The deploy job still ships one at a time and keeps the newest waiting commit.
- **`parity:legacy` fixed** by deleting stylesheet rules nothing renders (`.prevnext`, `.art-pn*`, `.doc-discover-*`, `.backlinks-h/count/list`, `.toc-col`, `.now-toc`, `.*-shell` focus-mode block, `.ts-an-*`, `.code-copy`). The check had been failing on master since the Post page rework.

---

## 2026-11-02 — Search: suggest it as a topic

- **Empty search shows the board's "Suggest it as a topic"** to everyone: `POST /api/search/suggestions` (5 a minute per address) stores the wording in `search_suggestions` (migration 0041) counting repeats, and the first ask of a wording rings the bell. Rust not compiled here.

## 2026-11-02 — Insert menu: describe it instead

- **"✦ describe it instead"** in the editor's Insert menu: the typed text goes to the AI, which answers with one block of site Markdown, inserted after the cursor.

## 2026-11-02 — Delete unused media

- **Media library "Delete N unused"** (EditorParts board): `GET /api/admin/media` reports `unused` per asset (no document, revision, cover or metadata refers to its URL), and the Library footer deletes them all after one confirm. Rust not compiled here (toolchain older than the dependencies); the SQL is a plain `not exists` pair.

## 2026-11-02 — Reading blocks on the Kit board, restyled

- **Kit board gets a "Reading blocks" section** (accordion, tabs, concept cards, service and stack cards, matrix, timeline, icon cards, meta pills) and `folio.css` its rules, scoped under `.rb` because the board already uses `.phase` and `.tabs`.
- **`_reading-blocks.scss`** is the app side: panel cards on a hairline, mono labels, one colour per card through `--c`. The markup the renderer emits is unchanged. The duplicate old rules in `_editor-inline`, `_misc-pages`, `_components` and `_responsive` are deleted.
- **EditorParts board** lists the 20 templates the Insert menu has (rainbow divider, signal list, portfolio hero and case-study links went with the project kind).

## 2026-11-02 — Graph page uses anneal's layout, panels polished

- The graph is now anneal's page: a header with title and tiles (Pages, Links, Where to start), then three columns inside the page frame: modes and panels on the left, the find bar and bordered canvas (legend top-left, count badge top-right, controls bottom) in the middle with the keys line under it, the selected page on the right. The floating glass panels, panel toggles, minimap-era insets and the phone bottom sheet are gone; on a phone the canvas comes first and the panels stack below.
- Side columns scroll inside the viewport with no visible scrollbar and `overscroll-behavior: contain`. Start cards carry topic and kind chips; the selected page shows topic, kind and read state, summary, links in/out and read time, tags (click to search), topics around it, up to eight neighbours, and Open as the primary action.

---

## 2026-11-02 — Home directive text: the fix (#85) had not deployed

- Prod still showed `home-divider:` / `featured-articles:` / `featured-projects:` because master CI has had no green run since #77, so the deploy job never shipped #85 (the renderer and seed code is correct). Added a regression test rendering the whole retired Home body. Prod needs nothing manual once a master commit goes green and deploys: the seed run on start replaces the stored home body.

---

## 2026-11-02 — Topic and Writing boards updated; layout fixes from a browser check

- **`Topic.dc.html` rewritten and `Writing.dc.html` extended** to match the shipped pages (curated landing; heatmap, kind/density row, Recently revised), so the boards stay the source of truth. Both carry their extra styles inline in the board.
- Fixes found in a browser (headless Chrome, mock API): the Topic stat strip wrapped to two rows (now five columns, two on phones), the Recently revised rows overflowed the page width, and the neighbourhood labels sat on their lines (halo added).

## 2026-11-02 — Writing and Topic pages made distinct

- **Topic is a curated landing, not a smaller Writing.** The topic rail, tag filters and full post table are gone; in their place: hero with a Start/Continue button and reading-time stat, a numbered reading path, series in the topic with progress, a mini "neighbourhood" graph of topics sharing tags (`TopicNeighbourhood`, static SVG), most read (last 30 days) and latest, posts-per-year bars, tags that link into Writing, and a chip row to hop to other topics. The exhaustive list lives on Writing (`/writing?topic=…`).
- **Writing is the feed.** Added a year-long publishing heatmap, month-grouped list, a series/standalone filter, a roomy/compact density toggle (both in the URL), and "Recently revised" in place of "Start here" (which moved to Topic; `startHerePath` deleted).
- Pure logic with tests: `activityGrid`, `groupByMonth`, `suggestPosts`, `recentlyRevised`, `relatedTopics`, `topicFacts`, `popularIn`. No board draws these additions; they follow the kit's panels, chips and rows. Not checked in a browser (parity harness needs a built backend).

## 2026-11-02 — Native comments paused

- **Comment boxes under posts are off** (`NATIVE_COMMENTS_ON` in `PostPage.tsx`) until GitHub Discussions replace them, at the owner's request. The queue page, API, table and the Settings switch stay; the queue's Library link and palette entry are hidden.

## 2026-11-02 — Typeahead on the Library, Settings, editor file and media searches

- Library search, Settings "Find a setting", the editor's Filter files and the media picker's search use `<Typeahead>`. The guard test's pending list is now `EXEMPT`: only Find/Replace in the document and the insert popover's block search stay raw, each with its reason. ADR 078.

## 2026-11-02 — Board gaps: AI budget tile, save as reading list

- **Notifications panel** shows the Notifications board's fourth tile, the share of the monthly AI cap spent, when a cap is set.
- **Discover "Read first"** gets the board's "save as reading list": it bookmarks every step, which the Writing page lists under Saved (`saveAll` in `lib/savedPosts.ts`).
- The Shortcuts board's highlight key (H) was already built; COVERAGE.md was wrong and is corrected.

## 2026-11-02 — Typeahead on the reader-side search bars

- **Wiki rail and shelf, Topic rail, Discover rail, Home Latest, Writing rail and the Graph find box** use `<Typeahead>` with suggestions from the data each page already holds (`lib/search/suggestSources.ts`: post titles + tags, book and page titles, topics and `#tags`, graph pages). Typeahead takes a `ref`, so the `/` shortcut still focuses Home's and the Graph's field.

## 2026-11-02 — Graph panel matches anneal's

- **Parity harness matches renamed page-local classes** (`prefixes` per screen in `parity/screens.mjs`: `c-card` is compared with `cal-card`, and so on for Main, Writing, Series, Graph, Discover, Calendar, Library, AuthorTools and Post), so a renamed class is compared instead of counted missing. The baseline was re-measured on master after this and the other threads' merges (all 26 screens plus EditorParts): it is the starting line for the burn-down, and the CI job still only reports.
- The graph's side panels, legend and controls now follow anneal's graph page (owner: keep it the same as anneal; this overrides the Graph board where they differ). Modes are Start / Looks like / Path with L, S, P keys; Start shows ranked list cards with an explanation; Looks like compares by shared tags, surroundings (neighbour overlap) or meaning (Discover); Path is one "Pick two pages" button and a stepped path. Right panel is "Selected" (kind, links/state/tags, topics around it, neighbours, Open / Looks like / Path from here) plus a "What the graph holds" fact box. Topics and Links legend sits top-left, a pages-and-links badge top-right, and the bottom bar is + − | Arrange Shake Fit view with anneal's keys line.
- Removed what anneal does not have: the minimap, zoom percentage, full screen, Labels/Clusters toggles, Hide read, Depth, From/To selects, Shapes legend, and "What looks off" with its helpers (`looksOff`, `neighbourhood`, `edgeKindsFor`). Colour by moved to the top bar.
- Added `.ly-how`/`.ly-dl` (anneal's fact box) to the reading kit; new tests for the two similarity rankings.

---

## 2026-11-02 — Shared Typeahead for search fields (first slice)

- **`components/ui/Typeahead.tsx`**: one search/filter input with live suggestions (the `.k-menu` popover, ARIA combobox + listbox, arrows/Enter/Tab-to-complete/Escape, matched letters marked, per-field recent searches, "no suggestions" and "searching" states). Suggestions come from a stable local `items` list (instant, ranked by the ⌘K `TypeaheadIndex`: prefix, typo and word-order tolerant) and/or a debounced, abortable `fetchSuggestions`. No second search engine and no new endpoint: the browser already holds the published index (`/api/search/index`, titles, tags, topics), and a keystroke ranks 2,000 entries in well under a millisecond.
- **`lib/search/typeaheadCoverage.test.ts`** fails when a raw `<input>` that looks like a search field (type="search", or placeholder/label saying search, filter, find) is added outside its `PENDING` list. Fields still to convert are listed there; the list only shrinks.
- Series rail filter converted. `recent.ts` takes an optional scope so each field keeps its own history.

## 2026-11-02 — Coverage audit and old-design purge

- **`docs/redesign/COVERAGE.md`**: app surfaces with no board, and board elements not built, with a recommendation or owner for each.
- **`/admin/comments` rebuilt from the kit** (page frame, `k-pill`, `k-empty`, `k-btn`); no board draws it, so it follows the Library's pieces.
- **Deleted unreachable old-design code**: `PageHeader`, `AdminLogout`, `DocArticle`, `PanelDocPage`, `SeriesBanner`, `usePhaseAccordion`, `useScrollSpy`, `lib/pageToc`, `lib/scheduleDateTime` (only imported by its test), plus the selectors they alone used (`admin-page`, `page-header`, `btn*`, `search`, `muted`, `form-error`, `cmt-mod-*`, `ra`, `pt-*`, `post-shell`, `toc-*`, `art-*`, `series-banner*`, `related-post*`).

## 2026-11-02 — Default site name is "Genuine's blog"

- **Tab title, OG/site name, RSS/JSON feed title, web manifest and client-side state pages (404, offline, 429, error) now default to "Genuine's blog"** instead of the hostname/"genuine.dev". The owner-set brand in Settings > Site still wins; `lib/pageTitle.ts` holds the default and the `<Page> · <brand>` helper.

## 2026-11-02 — Anneal port: toasts, connection bar, comfort settings, smoke test

- **Toasts:** `showToast({ text, detail, tone, action })` from `lib/toast.ts`, rendered by `ToastHost` in the root layout with the board's `.k-toast`. Four at a time; four seconds, nine when there is an action (Undo). The editor still has its own list.
- **Connection bar:** the admin shows a bar when the browser goes offline or a save fails without an answer, and clears it when `/healthz` answers.
- **Comfort settings:** page size (100/110/125%) and high contrast in the Appearance popover, kept in this browser and applied before first paint (`lib/comfort.ts`, `_comfort.scss`). Compact density was not ported: nothing here has optional lines to hide.
- **Smoke test:** `npm run smoke` drives a running site (pages load, 404, ⌘K, comfort settings persist); a non-blocking step in the parity CI job.

## 2026-11-02 — Typed CTF categories, LiveReading lint fix

- **`Select` `creatable`**: typing text no option matches offers `Create "text"`; the CTF category field uses it, so custom categories work again.
- **`useAnalyticsLive`** no longer calls `Date.now()` during render (react-hooks/purity); the snapshot clock is set on mount. `eslint .` is clean.
- Range sliders stay as they are: the boards draw none and both (`k-rng`, `rdl-rng`) are already custom-styled.

## 2026-11-02 — Home page frame uses the board's class names

- **Home's page and section frames are `.k-page` and `.k-sec`** (board `.page` and `.sec`; were `hm-page`, `hm-sec`), and the month ticks under the year strip are `.an-ax` as on the board (was `k-ax`). Parity (Main): 87 / 89 deviations, from 91 / 93. The Home intro was checked against a database holding the old home layout: a seed run replaced it with the intro paragraph.
- **The boards draw no sheen, halo or count-up on Home or Series**, only the staggered rise (`k-stag`) and the sweep on `.btn.go`, both already used; nothing else was added.

## 2026-11-02 — Redesign: TIL (Extras board)

- **`til` document kind** (ADR-079): written in the editor's kind picker like a post or wiki page, published or scheduled
  the same way, and kept out of everything that means "posts", the new-post email included. No migration.
- **`/til`:** "Short notes, between posts", one dated row per note, newest first; each opens at `/til/{slug}`.
  `GET /api/til`, and the feeds `/til.xml` and `/til.json` (Caddy and the dev proxy send them to the backend).
- **Graph, search, sitemap, Library:** notes are graph nodes (own colour and legend row), show in search and the
  sitemap, and the Library has a TIL collection. The feeds page's TIL row is back.

## 2026-11-02 — Redesign: glossary (Extras board)

- **Terms:** migration 0040 `glossary_terms`; `GET /api/glossary` (public, A–Z, with "used in N posts") and the owner's
  `POST /api/admin/glossary`, `PUT` and `DELETE …/{id}`. `/admin/glossary` (Library sub-nav, command palette) edits them (ADR-078).
- **`/glossary`:** "Terms, defined once", with a letter jump bar and one card per term.
- **Hovercards in posts:** the first appearance of each term in an article is dotted; hovering or focusing it shows
  the definition and a "used in N posts" chip linking to the term. Code, links and headings are skipped.


## 2026-11-02 — Redesign: newsletter archive (Extras board)

- **`/newsletter`:** "Every issue, on the web": each email sent as a card (`#N · title`, date, "1 post · N min read")
  linking to its post, newest first; linked from the feeds page. `GET /api/newsletter/issues` is public and reads the
  outbox, so there is no new table or migration (ADR-077).
- **Library's "last issue" fixed:** it grouped on the old outbox payload shape only, so an email queued since posts
  were snapshotted had no title. Both shapes now go through one SQL fragment (`outbox::new_post_slug_sql!`).
- Left out: "61% opened" (nothing tracks opens) and "2 TILs" (no TILs yet).


## 2026-11-02 — Redesign: Take it with you (Extras board)

- **Timeline directive entries render inline markdown** (renderer v3). Seeded timelines showed `**bold**` and `[text](/link)` as literal text; `parity/leaks.mjs` (`npm run parity:leaks`, a CI step) now fails on raw markdown, wikilink or directive source in the visible text of any public page or seeded post, which is how this was found.
- **EPUB:** `GET /api/series/{slug}/epub` builds the published parts as one EPUB 3 book (`infra/epub.rs`, the `zip`
  crate): a stored `mimetype` first, a navigation document, one chapter per part. Each part's rendered HTML is
  re-serialised as XHTML through `scraper`, dropping what needs a browser (scripts, buttons, images, inline styles).
  A series with no published part is a 404. No migration.
- **PDF and Print:** both open `/series/{slug}/print`, a bare book page (no header or footer) with a title page and
  each part on its own page, which opens the browser's print dialog; Save as PDF makes the file. No PDF library.
- **Series page:** the board's download card under the parts, with a cover tile and "N parts · M min".

## 2026-11-02 — One tooltip layer replaces native `title` bubbles

- **`components/ui/TooltipLayer.tsx`** (mounted by `SiteEnhancements`, placement `placeTip` in `lib/select.ts`): any element with `data-tip` shows a board-style tip on hover (350ms) or keyboard focus, flips below near the top edge, stays in the viewport, skipped on touch, honours reduced motion.
- All 50 `title=` attributes on elements and links became `data-tip`; the iframe keeps `title` as its accessible name. Removed the unused `.k-hinted` CSS-only tooltip.
- `lib/nativeControls.test.ts` now fails on a `title` attribute on a lowercase element or `Link`.

## 2026-11-02 — Settings unsaved-changes guard

- **Settings warns before losing edits**: any panel whose save control shows unsaved changes now makes the browser warn on tab close or reload, and the section rail asks to confirm (shared confirm dialog) before navigating away. Panels report through `SaveState`, so every section got it without per-page changes.

## 2026-11-02 — Anneal port survey

- Survey of what else anneal offers: docs/redesign/ANNEAL-PORT.md.
- The 503 page polls `/healthz` and reloads when the server is back (`lib/useServerRecovery.ts`), so readers mid-deploy don't have to click Try again.
- ConfirmDialog keeps Tab inside the dialog (`components/ui/useFocusTrap.ts`).

## 2026-11-02 — State pages checked against the Errors and States boards

- 401, 410, 500 and 503 carry the board's wording, buttons and reference lines already; the only gap found was the States board's centred cards, which use 40px padding where the Errors cards use 44px. `.st-centre` now uses 40px.

## 2026-11-02 — Custom date/time, checkbox, colour and number fields

- **Post: article optically centred, rails quiet by default** (owner request; the board left-aligns the column and draws the rails at full strength). The column is as wide as the owner's measure and centred in its track, shifted 16px to offset the unequal rails (236/268px), so text sits at the page's centre on wide screens. The rails sit at 86% opacity and return to full on hover or focus.
- **`components/ui/DateTimeField.tsx`** (logic `lib/dateTime.ts`): month grid with arrow/PageUp/PageDown/Home/End, typed 24-hour time (Arrow Up/Down step). Replaces the four `datetime-local` inputs (publish dialog, schedule prompt, calendar reschedule).
- **`Checkbox`**, **`ColorField`** (hex field + topic swatches, `lib/colorField.ts`), **`NumberField`** (digits only, arrow stepping): replace the topic Custom checkbox/colour input and the editor's Part and Points number inputs. Popovers share `useFloatingMenu` with `Select`.
- `lib/nativeControls.test.ts` now also bans native date/time/colour/number/checkbox/radio input types. Hidden `type="file"` inputs behind our own buttons and the board-styled range sliders stay.

## 2026-11-02 — Admin header lockup

- **The admin header's left label is now a lockup**: the logo mark, the `genuine` wordmark and an accent-tinted `ADMIN` scope badge in mono caps, all one link to `/admin` with the shared hover and press motion. The public header is unchanged; the badge and wordmark hide on phones like the old label.

## 2026-11-02 — Home intro no longer shows raw directive text

- **An unknown `:::directive` renders only its body**, never its name: the old output was a blockquote reading `home-divider: …`, which is what the Home intro showed. The editor still gets the "unknown directive" diagnostic.
- **A stored `home` page that still uses `:::home-divider`, `:::featured-articles` or `:::featured-projects` is replaced by the seed's intro** on a seed run, even if the owner saved it in the editor (those directives no longer exist, so there is nothing to keep). Other pages keep the owner-edit rule (ADR 073).

## 2026-11-02 — Graph mode tabs no longer overflow

- The Start / Neighbours / Path tabs used `1fr` columns, which grow to their content, so "Neighbours" was 92px against 80px for the others and its pill crowded the track. Columns are now `minmax(0, 1fr)` (equal, 84px at the 288px panel), the tab font is 12px, and the key hints are plain text instead of a third nested box. Measured at 1280, 1440 and 1800px: no button content wider than its box and no horizontal scroll in the panel.

---

## 2026-11-02 — Custom dropdowns and confirm dialog replace browser defaults

- **`components/ui/Select.tsx`** (logic in `lib/select.ts`, tested): listbox popover with arrow/Home/End/PageUp/PageDown, type-ahead, Escape returning focus, filter field past 8 options, collision-aware flip, accent highlight. Replaces every native `<select>` and both `<datalist>`s (CTF category, Library "Find a document"), and the `label.k-selbtn` select wrapper CSS.
- **`components/ui/ConfirmDialog.tsx`** (`useConfirm`, provider in `app/layout.tsx`): replaces `window.confirm` in comments, Library and Series deletes; Cancel takes focus.
- **`lib/nativeControls.test.ts`** fails on new `<select>`, `<datalist>`, `alert`/`prompt`/`confirm`. Still to convert: date/time/color/range/file/checkbox inputs, `title=` tooltips.

## 2026-11-02 — Smarter ⌘K palette

- **Recent group and frecency** (`lib/search/usage.ts`): documents opened and commands run from the palette are remembered in the browser and lead the empty palette; past use breaks ties in command ranking.
- **Fuzzy command search with highlighted letters** (`lib/search/fuzzy.ts`), also matching each command's keywords ("dark" finds Toggle theme).
- **Plain-phrase and prefix filters** (`lib/search/intent.ts`): `>` commands only, `#tag`, and phrases like "posts about rust this month" shown as "Read as…".
- **Page-aware commands in sections** (`lib/search/commands.ts`): This page, Go to, Reading, Author, Settings, Site; reader actions (contents, reading settings, text size, fonts, Markdown link, RSS) and, signed in, new post, author pages, every settings section, and Publish / Schedule / Unpublish / Preview / Save in the editor (`lib/editor/commands.ts`). Removed the AI commands that no code listened to.

## 2026-11-02
- Parity harness: `steps` in `screens.mjs` open a board's several overlays one after another, and EditorParts is now scripted (Insert, Link, Media, Publish, Shortcuts, New document); a step that can't open its dialog is a deviation.
- Editor inspector: tag box stays inside the panel (long tags truncate), Block and AI tabs keep their spacing.
- Header: the rightmost pill is now an "Ad" avatar that always links to the admin (`/admin` when signed in, `/admin/login` when not) with hover/press motion; it no longer shows the brand initials. Signed-out visitors previously had no way in.
- Editor panels: inspector fields grouped into persisted collapsible folds (Address, Describe, Tags and cover, Wiki, CTF, Search engines, Publish) with the closed fold's value as a hint; tags are chips with remove, Enter/comma to add and suggestions filtered as you type; meta description counter.
- Editor Explorer: groups fold (remembered), show counts, rows carry a title/slug tooltip, arrow/Home/End keys walk the tree, filter empty state names the query.
- Editor side panels resize by dragging their edge (or arrow keys, double-click to reset); widths are remembered (`lib/editor/panelWidths.ts`, tested).
- **Post: the right rail hides below 1360px (was 1180px)** so the article keeps a 65–75 character measure on laptops; the Series/Related content stays reachable from the contents sheet. Wider screens are unchanged: the board's 1360px frame and fixed rail tracks grow the margins, not the text.
- Analytics Readers view is live: `GET /api/admin/analytics/live` (WebSocket, owner JWT in the query like the notifications socket) sends a snapshot (reading now, views per minute for 30 min) every 15 s and on change, plus each real page view, finished read and newsletter confirmation as it happens. The panel counts up, scrolls its sparkline, shows connected / idle / offline, backs off on reconnect and closes while the tab is hidden. The Page views tile adds live views until the next fetch. Search queries are not logged anywhere, so none are shown.
- Editor inspector fits its 330px panel: grid column is `minmax(0, 1fr)` and fields, SERP preview and chips shrink and wrap instead of overflowing.
- Scrollbars hidden once in `_base.scss` (`*` + `::-webkit-scrollbar`); per-component rules and the `ui-scrollbar*` mixins removed.
- Header progress line is compositor-driven: `--sp` written by ref per frame (no React state), `scaleX` fill and `translateX` tip with a time-based transition, reduced motion respected.

## 2026-11-02 — Discover histogram without embeddings

- **Discover's right panel now shows the "all pages" histogram on the tag and full-text fallbacks too**: it was only drawn when embeddings exist, so a install with no embedding provider (prod today) never showed it. The fallback plots every page's tag-overlap or full-text score (best on the left, returned results accented); the API's `tags`/`words` internals gained `scores`. With embeddings it is still the true cosine-distance histogram.

## 2026-11-02 — anneal effects and accent ported site-wide

- **Shared motion layer** (`_motion.scss`, `lib/motion.ts`, `lib/pressEffects.ts`, `components/ui/CountUp.tsx`): route fade, `.k-stag`, `.k-shine`, `.k-sheen`, `.k-bump`, `.k-halo`, `.k-hinted`, the press ripple and a time-based count-up, all from anneal and the folio motion block. Table in `docs/redesign/MOTION.md`.
- **Accent everywhere like anneal**: `accent-color`, caret, selection, placeholder and field focus all follow `--acc`; hardcoded reds, pinks and tints in admin, components, editor and status partials now use the theme tokens.
- **Old motion tokens removed** (`--dur-*`, `--ease-out`, `--ease-spring`, `.reveal`, `.route-fade`); `--spring` added.
- **Check**: `lib/motionEffects.test.ts` fails on retired tokens or stray colour literals.

## 2026-11-02 — Graph canvas: visible nodes, anneal's effects, frame-rate independence

- Fixed nodes painting black: topic colours arrive as `var(--t-x, var(--dim))` and the canvas colour resolver only understood a bare `var(--x)`, so the invalid value was dropped. It now follows fallbacks (this also restores the minimap dots).
- Added the effects anneal's graph has: selecting a page lets non-neighbours recede, links of the selected page flow, node glow on dark themes, eased hover growth, staggered entrance, a hover tooltip, and cluster outlines drawn as hulls rather than circles.
- Physics now advances in fixed 60 Hz steps from elapsed time and the camera/hover easing uses time constants (`lib/graphClock.ts`), so a 120 or 144 Hz display settles in the same time as 60 Hz; the zoom readout no longer re-renders React every frame. The canvas draws between the last two physics steps (render interpolation), so every frame moves on a 120/144 Hz display. `prefers-reduced-motion` skips the entrance, flow and easing. Test: `lib/graphClock.test.ts`.

---

## 2026-11-02 — Error and state pages fill the window

- **State pages (404, 401, 403, 410, 429, 500, 503, offline and the newsletter screens) are full width**: the card was capped at 1000px (newsletter ones 760px) and centred inside the "Index pages" shell, so it read as a small rectangle. It now fills the window with the page gutters and the height under the header, as the Errors board's cards do. The shell around a state page drops its width cap (`main.shell:has(.st-page)`) because a 404 can render at any path.
- **`parity/bounds.mjs` (`node parity/bounds.mjs`)**: measures each screen's content band at 1280, 1440 and 1800px against its board. Errors is gated; other screens print for review.

## 2026-11-02 — Home and Series match the boards' names

- **Series part rows are `.k-part`** (the board's `.part`; was `sr-part`), so the parity check finds them.
- **The seeded "Crafting a parser" and "Caching algorithms" series have outcome cards** (Series board, "What you'll be able to do"); an existing series the owner edited is not touched.
- **The cover link on a post card has no underline**, as on the board's `.pc .cv` (parity: two Main deviations removed from the baseline).

## 2026-11-02 — Library, Calendar and header use the board's class names

- **Library and Calendar draw with the reading kit's board names** (`ly-page`, `ly-lay`, `rail*`, `ly-pn`, `ly-ps`, `ly-kv`, `ly-it`): the duplicate `k-ly-*`, `k-pn`, `k-rail*` set is no longer used by them. The Calendar's `cal-*` classes are the board's `c-*`. Bulk bar, row checkbox and chip row take the board names (`k-bulk`, `k-rowck`, `k-chips`).
- **Header**: logo, mark, avatar and skip link are `k-logo`, `k-mk`, `k-av`, `k-skip`, the names the parity check finds on every screen.
- **Parity**: the check knows the board's `.tblw` is the kit's `k-tbl`.

## 2026-11-02 — Library Discussions panel

- **Discussions panel** (Library board): the repository's five most recently active GitHub Discussions, each with its comment count or "awaiting reply" (a reader spoke last) and its age. The repository is a new `discussions_repo` (`owner/name`) in Settings → Site; the token is the server's `GITHUB_DISCUSSIONS_TOKEN`, because GitHub serves Discussions only through GraphQL, which refuses anonymous requests. With either missing the panel says what to set instead of showing nothing. `GET /api/admin/library/discussions`; no migration (the profile is a settings blob).

## 2026-11-02 — Library right rail: Site health and the This week brief

- **Site health panel** (Library board): images without alt text (counted from each published page's rendered HTML), broken links (the existing link checker) and the search index (published documents with no indexed text). `GET /api/admin/health` gains `images_without_alt` and `unindexed_pages`; each row opens Author tools.
- **"This week" brief** (Library board, AI on only): `POST /api/admin/library/brief` gives the model the drafts, scheduled documents and the most-read posts, and returns up to three cards (title, tag, sentence, button). A card's button opens its document; links to documents that don't exist are dropped. New AI feature `brief` ("This week on the Library") with its own switch in Settings → AI and a line in the usage log. The page asks once per browser session and on "refresh", because each write is billed.

## 2026-11-02 — Topic header matches its board

- **The Topics tab shows its count and is current on a topic page**: `NavSummary` gains `topics` (distinct topics across published posts), the Writing and Home tabs show it, and the Topic page names its tab so the pill is drawn as on the board.
- **The pencil in the header opens topic settings on a topic page**, as the board draws it for the signed-in owner.

## 2026-11-02 — Parity check, old styles removed, Graph from anneal

- **`docs/redesign/STATUS.md`: per-board status** (deviations per theme, missing classes, boards not yet compared), generated from the parity baseline, so the owner can see what is not built or changed yet.
- **Post page: the reading pill is a row under the left rail** (owner request). The Post board floats it bottom-right, where it covered the right rail and meta; a bottom-left column overlapped the contents rail at laptop widths. It is now a compact row aligned to the rail's left edge, tooltips and panels open upward, the contents rail stops above it, and the right-padding and docking logic are gone.
- **`frontend/parity` compares every board in `docs/redesign` with its route**: computed font, size, weight, line height, colour, spacing, radius, shadow and motion per class, board keyframes, and the page's HTTP status, in dark and light. It writes a unified diff per screen to `parity/out/` and fails on any deviation not in `parity/baseline.txt`. `just parity` runs it; CI runs it (reporting only until it has passed once there). `parity/legacy.mjs` fails CI on old-design code.
- **Boards and anneal, not the old design**: body line height 1.5, the boards' tint alphas, `--on-acc` and `--bad`, header tier-two pill tabs, buttons that inherit line height, xs button 28px. Default and Ayu themes, `--teal`, and about 120 unused stylesheet classes are deleted.
- **Graph moves like anneal's**: written links pull tight (34 px) and tag links hold loosely (170 px), repulsion scales with node size and the stage, speed is capped, the layout settles in view and frames itself after 2.6 s, and Shake joins Reheat.

## 2026-11-02 — Old-design leftovers removed

- Deleted components nothing imports any more (`ui/` select, checkbox, view toggle, filter and tag chip rows, pagination, confirm dialog, schedule input, row bars, list head, wide search, plus `LinkGraphCard`, `PostRows`, `NowDocPage`, `SearchResults`, `AdminDraftDoc`) and `lib/breadcrumb.ts`, `lib/readingStats.ts`, with the ~550 lines of SCSS only they used (date picker, graph card, search results, pager, modal, view toggle).

## 2026-11-02 — Fonts follow the boards and anneal

- **Labels are always JetBrains Mono and code is Fira Code**, as in anneal's `design.css` and the boards'
  `folio.css` (`--mono` for chrome, `--code` for programming text). Before, the Settings code font drove both
  `--mono` and `--mono-code`, and the default was Lilex, so every label, number and key rendered in a different
  face from the boards. Now `--mono` is fixed and only `--mono-code` follows Settings → Appearance; the default
  code font is Fira Code (ADR-069).
- **Inter loads weights 400-800** (it loaded 400 and 500, so the boards' 600/700/800 headlines were synthesized
  bold), and JetBrains Mono 400-700 always loads.
- **Topic colour follows the theme** (ADR-072): a topic takes one of the theme's slots (accent, function, violet, green, warn, bad), or a custom colour when it needs one. Settings shows the slot swatches with a Custom toggle; an unknown topic draws in the neutral colour. Migration 0038 adds `topics.tone`; no data is dropped.
- **The seed refreshes stale seed pages** (ADR-073): a seeded page the owner has not edited is replaced when the seed text changes, which clears retired directives still stored on production. An edited page is never touched. Migration 0039 adds `seeded_items.content_sha`.
- **Post page**: the rails use the board's 236 and 268 px tracks instead of the site's Library rail widths, and the reading pill has its own room beside the right rail. A `[[wikilink]]` with no label reads as the page's title.
- **`just parity [screen…]` is fast**: pages are compared in parallel, the board side is cached by file hash, and screenshots are opt-in (`--shots`). A full run takes about 40 seconds; one screen about 4.

## 2026-11-02 — Reset the owner's passphrase

- **`just prod-reset-password`** (`deploy/reset-password.sh`) sets a new passphrase on the running stack. Changing
  `ADMIN_PASSWORD` never did: it only seeds the account on an empty database. The script prompts twice without echo
  and pipes the passphrase over stdin to the new `reset-password` binary in the backend image, so it never reaches an
  argument, an env var or a log. `MIN_PASSWORD_LEN` is now shared with the settings page's change-password check.
  Steps are in `docs/DEPLOY.md`, "Forgot the passphrase".

## 2026-11-02 — Redesign: feeds (ReaderPlus board)

- **Per-series feeds:** `/series/{slug}.xml` and `.json` carry a series' published parts, newest first; a series with
  none is a 404, like a topic with none. Caddy and the dev proxy send them to the backend.
- **`/feeds` page:** the board's "Feeds for exactly what you read": everything, each topic and series that has
  something published, each with a copy button, and RSS / JSON Feed chips. The header's feeds icon opens it instead
  of downloading `feed.xml`.
- `k-cp` (the board's copy button) joins the kit.

## 2026-11-02 — Library: Series collection, Read to end, Newsletter panel

- **Series is a Library collection** (`/admin/series`): every series with its parts in order and the posts in no
  series; drag a post onto a part, onto a series' heading or out to "Not in a series", or move a part with
  Alt+↑/↓. Each move is one write. "Edit" opens name, description, status, planned parts, the completion
  sentence and the outcome cards (label, part, text, a diagram of up to seven boxes and arrows), with a live
  preview. "New series" creates one; "Delete series" leaves its parts as standalone posts (ADR-070).
- **Deleted**: the old series page, its `series-mod-*` styles, the `@dnd-kit/*` packages (nothing else used
  them) and the old series container helpers.
- **Read to end column**: the share of a document's depth-measured views that reached the end, from
  `GET /api/admin/docs/views` (`read_to_end`). Narrower than the board's centre, Topic, then Updated, then
  Read to end give way so the title keeps room.
- **Newsletter panel** in the Library aside: subscribers, the last send (delivered of emailed; there is no
  open tracking) and pending confirmations, from `GET /api/admin/newsletter/stats`, which now returns
  `pending` and `last_issue` too.

## 2026-11-02 — Redesign: Author tools, import

- **Import on Author tools** (`components/admin/tools/ImportCard.tsx`): start a draft from a GitHub gist (by
  address), a Jupyter or Rust notebook, or a Markdown file. The toast reports what came across ("1 heading,
  3 code blocks, 2 paragraphs") and opens the new draft. ADR-069.
- `domain::import`: the three parsers. Gist code files become fenced blocks with their filename; notebook
  outputs become `text` blocks or figures; Markdown frontmatter fills title, summary, topic and tags, and
  GitHub alerts (`> [!TIP]`) become callouts.
- `app::ImportDraft` stores notebook figures in uploads and the media library, picks a free slug and saves
  through `SaveDocument`. `POST /api/admin/import`; gists come from the GitHub API (`infra::gist`).
- `free_slug` is shared by duplicate and import (it was a loop inside `DuplicateDocument`).

## 2026-11-02 — Deploy smoke test opens a post page

- **The smoke test now also fetches a post** (the first one the `/writing` archive links to) after `/healthz` and `/`.
  Post pages returned 500 in production builds for a while while those two passed. A site with no posts skips the
  check rather than failing.

## 2026-11-02 — Redesign: what changed (ReaderPlus board)

- **Notes for readers:** a live document's History panel in the editor gets a "Notes for readers" list: one line
  per change, with `code`, ~~old~~ and ++new++ marks, each dated and removable. Migration 0037 adds
  `document_changes` (ADR-068); the API returns the notes with the page and the newest note's time on each post card.
- **Readers:** a page they read before its newest note opens with the board's "Updated since you read it"
  callout (once, then marked seen), the rail's "Updated · date · diff" row jumps to the "What changed" list under
  the article, which ends with "Published." The Writing archive and cards show "● updated".
- **Fix:** the highlight bubble no longer renders on the server, which broke every post page in production builds.
- **Cleanup:** `.ai-del`/`.ai-ins` moved from the editor-only stylesheet to the kit, since readers use them too.

## 2026-11-02 — Demo activity reaches production

- **Production now gets the demo activity the boards show** (ADR-068): about two months of page views and request
  logs (Analytics, Home counters, Calendar best slots, Library figures), the Notifications board's seven items, a
  draft ("PACELC in practice") and a scheduled post ("OAuth redirect bugs", never emailed), a review link with
  comments, three comments and likes on posts, editor revisions, and Discover's "Others asked". `infra::seed_demo`
  runs each block once ever, recorded in `seeded_items` as `demo:<block>`, so restarts add nothing and deletions stick.
- **`is_demo` on page_views, request_logs, notifications, comments, reactions and discover_question_asks**
  (migration 0036), so demo rows can be hidden or excluded later without deleting them.
- **Seed posts that predate card glyphs get their glyph** once, only where `metadata.glyph` is missing.
- **Not faked:** subscribers (they would be emailed) and AI spend (it counts against the real monthly cap).
- `seed --analytics` is now `seed --demo`.

## 2026-11-02 — Redesign: series completion card (ReaderPlus board)

- **Completion card:** once a reader has read every published part, the series page and the last part show
  the board's card: the turning medal (3/3), "You finished <name>", the series' length and the author's
  sentence, the parts' tags, "Next:" the next unfinished series, and Share.
- **Backend:** migration 0035 adds `series.completion` (the author's "You can now…" sentence, empty by
  default, ADR-066); the series API returns it and each part's tags. The lock-free seed series has one.

## 2026-11-02 — Demo seed reaches production

- **The backend seeds missing demo content on every start, production included** (ADR-065), so the seed posts,
  series and pages reach the live site on the next deploy with nothing to run by hand. It only adds what is
  missing: existing slugs are left as the owner edited them, and migration 0034 (`seeded_items`) records every
  seeded item so one the owner deleted is never re-created. Fabricated analytics remain dev-only.

## 2026-11-02 — Redesign: highlights and notes (ReaderPlus board)

- **Highlights:** selecting text in a post or wiki page opens the board's bubble: three colours, Note, Copy
  link (a text-fragment link that opens the page scrolled to the quote) and Share quote (the system share
  sheet, else the quote and link copied). `H` highlights the selection in yellow. Clicking a highlight opens
  its note (Delete, Save). A highlight with a note is underlined dotted.
- **My highlights:** a new button on the reading pill lists every highlight (this page's first, in reading
  order, then the rest newest first) with the board's quote cards, and exports them as Markdown. A
  highlight whose quote a later edit removed stays in the list, marked "not in this version".
- **Stays on the device:** highlights live in this browser's `localStorage` (`highlights`), never on the
  server. Each is anchored to its block (¶), the quoted text and its offset, and found again by the
  nearest occurrence of the quote, so edits elsewhere don't lose it (`lib/highlights.ts`, tested).
- **Shared placement:** the hover card and the highlight popovers use one `lib/placement.ts` (`placeCard`
  now takes a preferred side and can centre on its anchor). The hover card takes the board's glass.
- A draft under review (`/r/…`) has no highlights; selecting there still starts a comment.

## 2026-11-01 — Editor rebuilt from the Editor and EditorParts boards

- **`/admin/edit/[slug]` and `/admin/new` are 1:1 with the boards**: doc tabs, a doc bar, the format strip,
  an activity bar with Outline, Files, Search and History panels, the WYSIWYG canvas (meta chips, cover,
  title, dek, hover gutter with + and drag), a Markdown view with a round-trip check, and a right panel
  with Block, Document, Checks and ✦ AI tabs. One session hook (`useEditorSession.ts`) owns the editor,
  fields, layout and save state; the parts only read it (ADR-064).
- **Menus and dialogs from EditorParts**: the `/` block menu, `[[` wikilinks and the link popover; the
  Publish dialog (checklist, now or schedule with the best slot, stubs for missing links), Compare with a
  revision, Media (upload with progress, library, alt text), the shortcut sheet and the toasts.
- **New documents** start from a series (next part), the bug-bounty template, or notes (AI draft):
  `lib/editor/newDocument.ts`, tested.
- **"Email subscribers"** is a per-post switch in the Publish dialog, stored as `metadata.notify` (no
  migration); the save, Library and scheduler paths skip the newsletter when it is off.
- **Uploads report progress** (`uploadImage` uses XHR). The CSP allows `'wasm-unsafe-eval'` for the codec.
- **Benchmark gate**: `bench/editorCodec.mjs` now measures the WASM path against the recorded JS figures
  (`bench/editorCodec.baseline.json`) and fails when WASM is slower. `API` moved to `lib/apiBase.ts` (re-exported by
  `lib/api.ts`) so the WASM loader, and the benchmark that bundles it, don't pull in Next.
- **Phone editor from the Mobile board**: at phone width the editor takes the whole screen with its own top bar
  (×, status, saved, Publish) and a formatting toolbar kept above the keyboard by sizing the workspace to the
  visual viewport; the doc tabs, doc bar, format strip and status bar give way.
- **Phones**: the editor opens with both panels closed below 900px, where they slide over the canvas, and
  the workspace grid uses named areas so the canvas keeps its column when the activity bar is hidden.
- **Removed**: `EditorForm.tsx`, 22 old `components/editor/*` parts (RichEditor, Toolbar, SlashMenu,
  EditorInspector and the tabs, PublishModal, RevisionDiffModal, GrammarCheck and others),
  `components/admin/MediaLibrary.tsx`, `lib/directives`, `lib/editorDiagnostics`, `lib/editor/blockLocator`,
  `editorMarkdown.ts`, `useAiRequest.ts`, `isEditorDirty`, the packages `tiptap-markdown`,
  `markdown-it-container` and five TipTap extension packages, and the dead editor, media and theme-builder
  styles.

## 2026-11-02 — Redesign: hover previews (Extras board)

- **Hover previews:** resting on a link to another page of the site (a plain link or a wikilink) in a post or
  wiki page shows that page's card: topic, kind and minutes, title, summary, and "you've read N%" when the
  reader has started it. Keyboard focus opens it too; Esc, scrolling or leaving closes it. Devices without
  hover are left alone. The cards come from the ⌘K search index, fetched once on the first hover and
  revalidated by the server's 304, so there is no new endpoint. `lib/linkPreview.ts` holds the link
  matching and the placement (under the link, flipped above near the bottom, kept inside the window).

## 2026-11-02 — Redesign: phones, part two (Mobile2 board)

- **Graph on a phone:** Start / Neighbours / Path sit over the canvas instead of inside the folded left
  panel, and the selected page opens as a bottom sheet with a grab bar that closes it. The find bar takes
  the full width.
- **Admin header on a phone:** shows the page name ("Library", "Analytics"), search, mode, the bell and
  "+ New post". The "admin" label, View site and the initials give way. Before, they overflowed and covered
  the search button.

## 2026-11-02 — Redesign: phones (Mobile board)

- **Phone header:** one 52px tier with the logo, the page's name, search and mode. The area pills move to a
  **dock** at the bottom (read-progress rings, Explore's graph icon; the admin's Library, Analytics and
  Settings with their glyphs). Tier two stays as a sideways row of tabs where an area has more than one;
  Home goes without it, as on the board. `--nav-h` and the new `--dock-h` follow, so the graph still fits.
- **Reading bar:** on a post or wiki page the phone header becomes back, "38% · 11 min left" (a tap opens
  the contents) and share (the system share sheet, or copy the link). No dock there; the reading pill stays.
  Pages pass their reading time to the header through `HeaderPlace`.
- **Contents sheet:** the board's sheet replaces the plain outline: the sections read and the one you're in,
  the section count, and A−/A/A+ and Zen along the bottom. It used to open empty on phones because an old
  `.toc { display: none }` from the retired article layout hid its list; that rule and five other dead
  rules for retired classes are gone from `_responsive.scss`.
- **One scroll sampler:** the header bar, the contents rail, the sheet and zen now share
  `lib/useReadingPosition.ts` (`useScrollProgress`, `useCurrentSection`) instead of three copies; zen's own
  `readProgress` and `minutesLeft` are gone in favour of `pageProgress` and `postOutline.minutesLeft`.

## 2026-11-02 — Continuous deployment is live

- **Every green commit on `master` now deploys itself to production** (blog.genuinebasil.dev), the way anneal
  does: the workflow tests, builds sha-tagged images, retags them `latest`, and runs `deploy/deploy.sh` on the
  VM over SSH through a forced-command key.
- The one-time setup is done: a dedicated `genuine-dev-ci` key restricted to `deploy/ssh-deploy.sh` (its own
  line in `~deploy/.ssh/authorized_keys`, next to anneal's), the `DEPLOY_SSH_KEY`, `DEPLOY_HOST` and
  `DEPLOY_KNOWN_HOSTS` repository secrets, and the VM's checkout brought up to `master` so the script exists.
- First deploy verified: backend and frontend healthy on the commit's images, migrations 15 → 33 applied,
  `/healthz`, `/`, `/api/status` (reports the build) and `/admin/login` answer 200. `deploy.sh` took a
  backup before each deploy (`~/genuine.dev/backups`). Migration `0027_remove_projects` removed the old
  `about` page; the backup keeps it.

## 2026-11-01 — Redesign: Themes (Appearance popover)

- **The header's Appearance popover is the Themes board:** Mode (System, Dark, Light), theme cards with a
  preview of each family's page, text and accent, the accent swatches, and Motion. `⌘⇧L` opens it.
- **A reader's family and mode are stored apart** (`themeFamilySession`, `themeModeSession`), so "Nord,
  following my system" is possible: System clears the mode, picking a family keeps it. `resolveTheme` and
  the boot script take both. The page follows the OS live while the mode is System (ADR-063).
- **Motion switches** (`lib/motion.ts`): Animated accent words (defaults to the owner's setting) and Reduce
  motion (`html[data-motion="reduce"]` stops animations and transitions site-wide). Both are applied before
  first paint.
- Removed: `setSessionTheme`, `clearSessionTheme`, the time-of-day mode (`resolveTimeOfDay`,
  `setSessionThemeAutoByTime`) and the old four-column family grid.

## 2026-11-01 — Redesign: Zen

- **Zen reading** (Zen board), on the Post page's reading pill: the floating bar (title, how far in, minutes
  left, Esc), the progress line along the bottom, and the header and footer faded until hovered.
- The Aa panel in zen swaps Font and Lines for **Page** (Night, Paper, Day), **Focus paragraph** (every
  paragraph but the one being read is dimmed) and **Hide images**. New reading prefs: `zenPage`,
  `focusParagraph`, `hideImages`, applied before first paint by the boot script.
- Zen centres the column with room for side notes. Esc closes an open panel first, then leaves zen.
- `lib/zen.ts`: progress, minutes left and the focused paragraph as pure, tested functions.
- Removed the dead `html.focus-mode .hdr { opacity: 1 }` rules in `_reader.scss`.

## 2026-11-01 — Redesign: Author tools, social card

- **Share images** for posts (`app/social/[slug]`, `components/social/SocialCardArt.tsx`, `lib/socialCard.ts`):
  1200×630 PNG in Title, Diagram (title beside the cover) or Quote layout, with an optional title override.
  The post page's `og:image`/`twitter:image` use it unless the post has its own SEO image; the URL carries a
  hash of what the card draws, so it is cached for good. ADR-062.
- **Social card on Author tools** (`components/admin/tools/SocialCardPanel.tsx`): the same drawing scaled as
  a preview, layout, title override, quote (offered from the post's first blockquote), and whether the title
  reads whole on X and LinkedIn. Saved through `PUT /api/admin/docs/{slug}/social` (`domain::SocialCard`).
- Author tools' document picker moved above the cards ("Working on"), shared by review links and the card.
- Fonts for the image: Inter (Regular, Display ExtraBold) and JetBrains Mono Medium in `frontend/assets/og`,
  with their OFL licences.

## 2026-11-01 — Discover: "Others asked"

- **"Others asked"** in Discover's right panel (Discover board): the questions other readers asked whose top
  result is this page (or this question's top result), most asked first. Approved by the owner; migration
  0033 adds one table, `discover_question_asks`, and touches nothing else (ADR-061).
- Counted per visitor per day with the daily hash analytics already uses, and shown only once asked on two
  visitor-days, so a single reader's question is never published.
- The browser reports a question with `POST /api/discover/questions` after its results show; the search
  stays a GET with no side effects.

## 2026-11-01 — Redesign: Author tools, content health

- **Content health card** on Author tools (`components/admin/tools/ContentHealthCard.tsx`,
  `GET /api/admin/health`): external links that return 404/410, crates pinned behind their latest release
  line in published `Cargo.toml` blocks, posts nothing links to (with tag-mates to link from), and posts
  untouched for 18 months that are still read. Each row opens its list with links into the editor.
- **Background checker** (`infra::health`): a minute after start and every six hours, rechecks external
  links older than a week and crate versions older than a day; answers cached in migration 0032
  (`link_checks`, `crate_versions`). Manifest parsing and version comparison in `domain::health`. ADR-060.

## 2026-11-01 — Editor codec in Rust (WASM)

- **The renderer is a crate of its own** (`backend/crates/render`), linked by the API and compiled to WASM
  (`crates/render-wasm`, served at `/api/editor/render.wasm`) for the admin editor: one parser for the site and
  the editor (ADR-059).
- **A direct Markdown writer** replaces comrak's formatter for the editor's save path. It follows CommonMark's
  flanking rules so text always reads back as written; property tests run 2,000 random marked texts per case.
- **A compact save stream** (`lib/editor/wire.ts` → `render::editor::from_wire`) replaces JSON from `getJSON()`.
- **Syntax highlighting is the render crate's `highlight` feature**; the WASM build leaves it out (686 KB, was
  2.9 MB) and the editor keeps lowlight, which is about 20× faster in the browser.
- **Benchmark** `frontend/bench/editorCodec.mjs` (Chromium): open is about 5× faster than tiptap-markdown,
  save 1.3–7× faster, at 1× to 32× a long post.
- CI clippy-checks the WASM build and runs the render tests without syntect.

## 2026-11-01 — Redesign: Author tools (review links, writing goals)

- **Author tools** (`/admin/tools`, a Library header tab; `components/admin/tools/*`,
  `styles/_author-tools.scss`), from the AuthorTools board. This change brings two of its five cards;
  content health, the social card and import follow.
- **Draft review links:** a private link to one draft for 1, 7 or 30 days, read-only or open to comments,
  revocable (migration 0031 `review_links` + `review_comments`, `domain::review`, `infra::reviews`,
  `api::reviews`). Reviewers open `/r/{token}` with no account, select a passage to quote it and leave a
  named comment (rate-limited, honeypot); the owner's bell rings and the owner replies or resolves from
  the card. ADR-058.
- **Writing goals:** posts-a-month goal (`site_settings.writing_goal`), this month against it, the
  streak of months that met it, words published in 30 days, the next best slot, and 26 weeks marked
  published / drafted / missed (`domain::goals`, `infra::writing`, `GET /api/admin/writing/stats`).
- Avatar initials and colours moved to `lib/avatar.ts`, shared by post comments and review comments.

## 2026-11-01 — Redesign: Settings and the newsletter emails

- **Settings is one page with a rail** (`components/admin/settings/*`, `styles/_settings.scss`), 1:1 with
  the Settings and SettingsMore boards: Profile and SEO, Appearance, Navigation, Topics, AI, Newsletter,
  Analytics and comments. The old settings index, Theme and Layout pages, `FontSettingsPanel`,
  `UiPillToggle` and their styles are deleted; `/admin/settings/theme` and `/layout` redirect.
- **Theme model simplified (owner's call):** per-page overrides, custom themes, theme import/export and
  the site accent picker are gone, front and back. The site keeps a default family, the families readers
  may pick (`pickableFamilies`) and animated accent words (`html[data-accent-words="off"]`). ADR-056.
- **Page widths are site settings** (`site_layout`, `GET /api/layout`, `PUT /api/admin/layout`): reading
  column, index pages, both rails and which rails a post shows, set before first paint for every reader
  instead of in the owner's own browser.
- **AI controls:** each feature (now including Ask your analytics) can be switched off; spend has a monthly cap; every call is logged with
  tokens and cost (migration 0024 `ai_calls`); a connection test; reindex runs in the background with
  progress, pause and "changed only". Over the cap or switched off, AI answers 403 and search drops its
  meaning tier.
- **Settings → Topics edits the topic record** (label, colour, description, cover, up to three start-here posts in order). Each colour is checked
  against every theme readers can pick (WCAG 3:1, `lib/contrast.ts`), with a passing shade suggested.
- **The navbar clock** shows the visitor's own time zone; the owner-only time-zone setting is removed.
- **Newsletter emails** follow the Email board: designed HTML with a plain-text part, light with a dark
  override, the post's topic, reading time, series part and other recent posts, captured at publish.
  `List-Unsubscribe` + one-click POST (RFC 8058). "<Topic> posts only" narrows a subscription (migration
  0026 `subscribers.topics`, `/newsletter/topics/[token]/[topic]`; series followers are unaffected). Settings → Newsletter previews each
  email in a light and a dark client and sends a test. ADR-057.
- **Panel page shell removed:** with Writing on the page frame, nothing renders `.panel-fullbleed`/`.panel-stage`, so `AppChrome`'s panel branch and their styles are deleted.

## 2026-11-01 — Writing page rebuilt from its board

- **`/writing` is 1:1 with `docs/redesign/Writing.dc.html`**: a left rail (search, topics with read share and their record's description, series with done/total), head tiles (posts, read ring, saved, this year), a filter bar (read state, length, sort, view) and three views: list (year-grouped table), grid (topic covers) and timeline (month bars per year). Right rail: Start here, Most read (`/api/popular`), Follow. Every filter lives in the URL (`?topic=&tag=&q=&state=&length=&sort=&view=&page=`), and L/G/T switch views. Logic is pure in `lib/writing.ts` (tested); the page is `components/writing/WritingPage.tsx`.
- Follow links to the topic's feed at `/topics/<key>.xml` (from the Topic page work), or `/feed.xml` with no topic.
- Start here uses the topic's owner-picked posts (`topics.start_here`, the same choice as the topic page via `lib/topicPage.startHere`), falling back to its first three posts.
- Deviations: pagination is hidden in the timeline view (a timeline is the whole archive); the table drops the series, then date and topic columns when the middle column is narrow, since the board's two rails leave about 640px at 1440px wide.
- Removed `WritingIndex.tsx`, `ArticleGridCard.tsx` and their orphaned styles (`wri-shell`, `wri-post-row`, `wpr-*`, `new-badge`, `series-pill`, `pt-tag*`, `fc-path`, `fc-chips`), and the now-unused panel-page branch in `AppChrome`.

## 2026-11-01 — Backend image: WASM gzip step

- **The backend image compresses the editor WASM with `gzip -c`.** Cargo hard-links the artifact into
  `deps/`, and `gzip -k` refuses a file with links, so the image build failed after the release compile and
  master still could not deploy.

## 2026-11-01 — Redesign: Home

- **Home is the Main board, 1:1** (`components/home/*`, `lib/home.ts`): the intro (eyebrow "Writing since … ·
  last post …", the tagline with its last word lit, the intro paragraph, and the Posts / Series / You've read
  tiles), the featured row (the newest pinned post as the lead with its topic's cover and code glyph, then
  three), "Pick up where you left off", Latest (filter, topic chips, sort, grid or list, save, read state),
  Series stage cards, Topics cards, the year at a glance, and the glyph marquee (Built is left out: the
  Projects page was removed). Phones follow the Mobile
  board (headline, compact lead, chips, posts as rail rows).
- **No posts yet** renders the Empty board's "Home · no posts yet" cell, with its own subscribe form
  (`NewsletterForm` now takes an `id`, so it can appear twice on a page).
- **Where the intro comes from:** the headline is the site tagline (Settings → Site), and the paragraph under
  it is the `home` page's body. The home page is no longer a CMS layout: the `:::home-divider`,
  `:::featured-articles` and `:::featured-projects` directives, their renderer code, the slot-parsing regex
  (`lib/homePage.ts`) and the old `HomePage.tsx` are deleted, and the seeded home body is the intro paragraph.
- **Featured** is still the owner's pin (`metadata.featured`, `isFeatured`, renamed from `projectIsFeatured`).
- **Header tabs for Home** follow the board: Featured, Latest, Continue reading, Topics (no Projects). In-page tabs
  share the page's path; the first is current.
- **`/` on Home** focuses the Latest filter (the board's key hint), as the graph does for its own find; elsewhere
  it is still site search.
- Shared styles for the reading pages, added to `_reading-kit.scss`: `k-wrap`, `k-ping`, `k-h1`,
  `k-lead`, `k-rv`, `k-vw`, `k-vr`, `k-tbar`, `k-dens`, `k-ax`, `k-marq`, and `label.k-selbtn` around a native
  select. `k-btn` gains `.kb` and the board's shine on `.go`. Home's own classes are in `_home.scss`; its dead
  `home-proj-*` block is gone.
- **Series part labels** (migration 0030, ADR-055): `documents.series_label`, a short name for a part in its
  series. The series cards caption their parts with it ("queue → reclaim → ordering → (soon) A Treiber stack"),
  falling back to "part N". `SeriesPlacement` and `/api/series` parts carry `label`; the editor's series fields
  gain a part label; the seed labels its parts. The migration backfills seeded labels and code glyphs once.
- **Code glyph in the editor**: posts get a "code glyph" field (`metadata.glyph`), the lines of code drawn on
  the post's cover, lead art and side thumbnails.
- **Lead story response**: "♥ N · N comments" under the lead, from the Post page's reactions and comments.
- **Continue reading tab** counts the posts this reader has started and not finished.
- **`--code` was never defined** in the app, so `.cov em` fell back to the default font; it and the Home glyphs use
  `--mono-code`.
- Reader-progress helpers (`seriesStage`, `continueItems`, `minutesLeft`) moved to `lib/homeProgress.ts`, so the
  server-rendered Home doesn't import `readHistory`'s hooks.

## 2026-11-01 — Redesign: Topic page

- **`/topics/{key}` is the Topic board, 1:1.** Rail of every topic (filterable by name, description or tag,
  with a share-of-posts rule and "N read"), hero with the topic's description and a stat strip, the topic's
  tags as AND filters over its post table (selection in the URL, `?tag=a&tag=b`), "Start here", the series
  that touch the topic and its feeds. Built on `_reading-kit.scss`; `lib/topicPage.ts` holds the tested rules.
- **Tags are filters, not pages.** `/tags` and `/tags/{tag}` are gone and permanently redirect to `/topics`,
  which lands on the biggest topic, or on the topic with the most posts carrying `?tag=`. The old tag pages,
  `lib/tags.ts` and the `.tag-cloud`/`.tag-chip` styles are deleted. Header tabs, the footer and post tags link
  to topics.
- **Per-topic feeds.** `/topics/{key}.xml` and `/topics/{key}.json` (backend, 404 for a topic with no posts)
  replace the feeds' `?tag=` filter. Caddy routes them to the backend; Next rewrites them in dev. The sitemap
  lists each topic page instead of `/tags`.
- **One rule for a document's topic and tags.** `domain::metadata_topic` / `metadata_tags` replace the three
  copies in the graph, Discover and the feeds.
- **"Start here" is the owner's pick.** Migration 0029 adds `topics.start_here` (up to three post slugs, in
  order; validated in `domain::Topic`), served by `GET /api/topics` and saved by `PUT /api/admin/topics`. The
  page falls back to the topic's earliest posts until a topic has picks. Settings → Topics edits it.
- **Header crumb** reads "Writing / Rust" through the shared `HeaderPlace`.
- `ArticleTable` (only the old tag page used it) is deleted.
- **Kit:** `.k-strip` (board `.strip`) and `.k-kbar .lab` added to `_reading-kit.scss`. `/topics` joins AppChrome's frame pages.

## 2026-11-01 — Redesign: Analytics and Notifications

- **Analytics is two pages from the board, 1:1.** `/admin/analytics` (Readers) and `/admin/analytics/server`
  (Server) replace the old Settings → Analytics grid; the old URL redirects. Widgets are fixed where the
  board puts them. `AnalyticsDashboard.tsx`, `react-grid-layout` and its saved layouts are deleted.
- **Readers:** range and compare-with-previous, topic filter, KPIs with sparklines, visitors per bucket with
  the previous period dashed and a tooltip naming the top page, top content with read-to-end and trend,
  referrers, how far people read, when people read (a weekday × hour heatmap in the owner's time zone with
  the best slot), reading now, newsletter and likes/comments. "Ask your analytics" answers from the same
  payload through the configured AI provider (`POST /api/admin/analytics/ask`). Before the first view the
  page shows the Empty board's cell.
- **Read depth.** Migration 0021 adds `page_views.view_id` and `depth`. The beacon reports a view when it
  opens and again when it closes with the time read and the furthest quarter reached, which gives the depth
  funnel and "reading now".
- **Server:** host CPU, memory, swap, load and disk from the `sysinfo` collector, now kept as a day of
  per-minute samples; requests per minute, response time p50/p95/p99 with the slowest routes, database size
  and connections, a live request log, the running build, health chips, and the API's own process
  (CPU, memory, threads, open files) in place of the board's container list, since the Docker socket stays
  unmounted.
- **Analytics SQL behind a port.** `AnalyticsRepository` (`infra::analytics_repo`) replaces the analytics
  queries in `infra::repo`; ranges, buckets, depth and the best-slot rule live in `domain::analytics`.
  The endpoints are now `/api/admin/analytics/{readers,server,ask}`; `/logs`, `/health` and `/system` are gone.
  The Library's views and the Calendar's best slots read through the same port (`views_by_path`,
  `reading_hours` in UTC), so the old analytics section of `infra::repo` is gone entirely.
- **Notifications panel from the board.** A glass panel under the bell: new / scheduled / comments this week,
  "Needs you" (grouped repeats, dismiss to read, retry for a failed re-embed), an Earlier timeline, and
  links to Calendar, Analytics and Settings. `NavbarNotifications.tsx` and its styles are deleted.
  Notification timestamps are now RFC 3339 (they were Rust's display format, which browsers can't parse).

## 2026-11-01 — Redesign: the Series page

- **`/series` and `/series/[slug]` are one page, 1:1 with the Series board.** The rail lists every series (In progress / Complete, a filter, this reader's progress through each); beside it the hero (where the reader is, minutes left, Start/Continue, Follow), the parts with per-part progress and the dashed planned ones, and the outcome cards. The bare `/series` opens on the first series still being written. Reading logic is pure and tested (`lib/seriesView.ts`).
- **A series with no parts** renders the Empty board's cell: PLANNED pill, "Parts appear here as they are published.", and "Part 1, in progress · Follow".
- **Follow a series** (migration 0022, ADR-053): `POST /api/newsletter/follow`, `subscriber_series`, `subscribers.all_posts`; a follower is emailed about that series' new parts only. The follow panel opens under the button and uses the same check-your-inbox and slow-down pages as subscribing.
- **Outcome cards** (migration 0023, ADR-053): `series.outcomes`, validated by `domain::SeriesOutcome`, returned on `/api/series*`, seeded for the lock-free series as on the board.
- **Kit:** `k-phase`, `k-segs` (one copy; `.plan` for a planned part), `k-grow`, `k-card` with `.dia/.bx/.ar` in `_reading-kit.scss`; `k-btn.lg` (the board's full-size `.btn`) in `_kit.scss`. `/series` is a frame page in `AppChrome` with no footer, as the board ends.
- **Removed:** `SeriesList`, `SeriesPartsList`, `SeriesGridCard`, `SeriesPartGridCard`, the `.series-card/.series-part/.series-shell` and `post-table--series*` styles, the `series` list-table and view-mode variants, and the Series page-width setting (the page draws its own frame). The tag pages' leftover `series-page/series-back` classes are renamed `tag-page/tag-back`.

## 2026-11-01 — Remove projects and the About page

- **The project content kind is gone** (owner decision: projects live on the static site at
  genuinebasil.dev). `Kind::Project`, `/api/projects`, project nodes in the graph and Discover, the
  Projects search group, the admin Projects filter/stat/nav link and "feature" toggle, the editor's
  `project` kind and tech-stack field, and the three seed case studies (NotiQ, Bedrock, genuine.dev).
- **The About page is gone:** the seed `about` page, and the `projects` and `about` theme page-override
  keys (`PAGE_KEYS`, `lib/theme.ts` and the boot script).
- **Case-study-only directives removed:** `:::hero`, `:::rainbow`, `:::comm-table`,
  `:::signal-list`/`:::sig`, `:::footer-links`, `:::featured-projects`, `:::portfolio-projects`, with their
  insert templates, AI prompt reference, grammar entries and styles.
- **About and project styles deleted:** the `.about-*` page shell, the home "selected projects" rows, `.proj` cards,
  project table and row variants, and their responsive and focus-mode rules; nothing renders them any more.
- **Discover loses its scope switch.** The "Posts + wiki" chip, `?scope=all` and the backend `Scope`
  enum only ever existed to leave projects out; with no projects every scope returned the same pages.
- **Migration 0027 (irreversible):** deletes every `kind = 'project'` document and the `about` page (with
  their tags links, comments, revisions, reactions, embeddings, code blocks and outgoing wikilinks by
  cascade), and strips the `projects`/`about` keys from the stored site theme's page overrides.
- **Dead frontend code deleted:** `ProjectsShell`, `ProjectCard`, `ProjectGridCard`, `ProjectStatusBadge`,
  `components/portfolio/*`, `lib/projects.ts`, `lib/projectLinks.ts`, `lib/projectStatus.ts`,
  `lib/features.ts`, the projects variants of `ListTableHead`/`viewMode`/pagination, and
  `NEXT_PUBLIC_SHOW_WIP_PROJECTS`.
- **Fixed: seed content and directive HTML still used the retired colour tokens** (`--surface2`, `--faint`,
  `--blue`…), so SVG diagrams drew black boxes. Renamed to the board vocabulary in `seed.rs` and
  `render.rs`; `RENDERER_VERSION` → 2 so stored documents re-render.

## 2026-11-01 — Release build fix

- **`infra::search` is compiled in release builds again.** A stale `#[cfg(debug_assertions)]` left on the
  line above `pub mod search` made the module debug-only, so `cargo test` passed while the release Docker
  build (`api/search.rs`, `infra/discover.rs`) failed and no master commit since the Search palette could ship.

## 2026-11-01 — Redesign: Library and Calendar

- **Library is `/admin`, 1:1 with the Library board.** One page for every kind: summary tiles, a rail of
  collections (Everything, Posts, Wiki, Pages), a toolbar with search, status chips, sort and a
  List / Board switch, and an "Up next" aside. List is a paged table (title, status, views, updated) with
  row menus and a bulk bar (publish, schedule, unpublish); Board is a Draft / Scheduled / Published kanban
  you drag cards across. `/admin/posts`, `/admin/pages` and `/admin/wiki` open the same
  page on that collection. The Wiki collection shows books and their chapters, reordered by drag or
  Alt+↑/↓. With no documents yet, the page shows the Empty board's first-run checklist.
- **Calendar is `/admin/calendar`, 1:1 with the Calendar board.** Month, week and list views of what was
  published and what is scheduled; drag a scheduled post to another day to move it (same time of day),
  or drag a draft from the tray onto a day to schedule it at that day's best hour. A day card offers Open,
  Reschedule and Publish now. Summary tiles show this month, scheduled, drafts and the publishing streak;
  "Best slots" lists the weekday and hour readers arrive most, in local time.
- **The document lifecycle is a domain type.** `Lifecycle::{Draft, Scheduled { at }, Published { at }}`
  with tested transitions (scheduling needs a future time; a published document can't be scheduled, only
  unpublished first; republishing keeps the first publish date). Migration 0019 adds
  `documents.scheduled_at`, moves `metadata.scheduled_for` into it as status `scheduled`, and adds check
  constraints so status and dates can't disagree. The scheduler goes through `publish_if_due`.
- **New endpoints.** `PUT /api/admin/docs/{slug}/lifecycle` (publish, schedule, unpublish without a full
  save), `GET /api/admin/docs/views` (views per document, from `page_views` by public path) and
  `GET /api/admin/calendar/slots` (busiest weekday/hour slots once there are 200 views).
- **Fixed: every save of a published post re-sent the newsletter.** Notification now goes out only when a
  document goes live (`SavedDocument::went_live`).
- **Removed:** `lib/adminDocs.ts`, `AdminGridCard.tsx`, `AdminFilterPanel.tsx`, `WikiTreeEditor.tsx`, the
  old admin grid/filter styles and the unused `admin` view-mode preference.

## 2026-11-01 — Reading data: series and topics records, most read, reader state

- **Series record** (migration 0018): `series` table (slug, name, description, status, planned parts) and `documents.series_id`/`series_part`, migrated from `metadata.series`. Parts stay unique and gapless; saving a post at part *n* inserts it there. Public `GET /api/series`, `/api/series/{slug}` (published parts only); admin CRUD under `/api/admin/series` and `PUT /api/admin/series/{slug}/parts` (whole membership in one write). Every document DTO carries `series: {slug, name, part} | null`; the save request takes `series: {name, part} | null`.
- **Topics record**: `topics` table (key, label, colour, description, cover), seeded with the seven curated topics plus any owner colour overrides, replacing `site_settings.topic_colors`. `GET /api/topics`, `PUT /api/admin/topics`. The layout emits `--t-<key>` variables, so `topicColor()` is a CSS value that's right on first paint; the hardcoded `TOPIC_COLORS`, `$topics` and `.t-*` copies are gone.
- **`GET /api/popular?days=30&limit=3`**: most-read published posts from page views, `{slug, title, topic, href, rank, views, share}` (`views` added 2026-12-20).
- **Reader state** (browser only): `lib/readHistory.ts` now keeps per-post progress (`READ_PERCENT = 90`, `continueReading`, `useReadHistory`, `clearReadHistory`), folding in the old finished-only list; `lib/savedPosts.ts` for saved posts.
- Admin series board writes one call per drop now, so the partial-failure "retry" state is gone. Dev seed creates three series (one complete, two in progress with planned parts).

## 2026-11-01 — Deploy pipeline, the anneal way

- **CI guards migrations** (`scripts/check-migrations.py`, "Migration safety" in the backend job), ported from
  anneal's progress-safety check: an applied migration can't be edited, renamed or deleted (sqlx would refuse
  to start), and a new one that can destroy data (DROP TABLE/COLUMN, TRUNCATE, DELETE FROM, ALTER COLUMN TYPE,
  UPDATE without WHERE) fails unless it says `-- allow-data-loss: <why>`, which shows as a warning on the run.
- **`docs/DEPLOY.md` describes production as it is**, in anneal's shape: the VM shared with anneal
  (`46.224.108.227`), the checkout at `~/genuine.dev`, how CI, the forced-command key, the gateway and backups
  fit together, the destructive migrations already on master (0016, 0017, 0020), and the owner-only one-time
  setup as exact commands. The runbook had a wrong IP and the `/srv/folio` path, and `ssh-deploy.sh` named
  `genuine-folio`; the README's migration guide now uses `genuine.dev` too.

## 2026-11-01 — Redesign: the Wiki and Wiki index pages

- **`/wiki` is the WikiIndex board, 1:1** (`components/wiki/WikiShelf.tsx`, `styles/_wiki.scss`): "The shelf."
  with Books / Pages / You've read tiles, a find-a-page filter (`/` focuses it), and Books / A–Z / Recently
  changed. Books are the board's cards: topic, title over its rule, numbered pages with ✓ for the ones read,
  and the read bar with "updated" or "complete". A–Z and Recently changed list every page in the Writing
  board's table, since the board draws only the Books view. The view is in the URL (`?view=`), so the
  header's Books / Recently changed / Index A–Z tabs and the page agree.
- **Wiki pages are the Wiki board** (`components/wiki/WikiPage.tsx`, `WikiRail.tsx`, `WikiHistory.tsx`): the
  left rail lists every book (pages, read bar, topic, progress), the open book showing its numbered pages;
  the article is centred with "Book / Page n of m", topic, minutes and "updated … · n edits", the Post
  page's body and outline components, and prev/next by page that steps into the neighbouring book at either
  end. The right rail has On this page, Linked from (by kind) and History. A book's own URL is its root page.
- **API:** `GET /api/wiki` returns books with their pages in reading order (`domain::wiki::shelve`), replacing
  the frontend's copy of the tree logic; `GET /api/wiki/{slug}/history` labels each published version against
  the one before it (`domain::history`; no migration, as revisions have no note). List and detail items carry
  `updated` (`Document.updated_at`). `/api/nav`'s `wiki` lists books with their pages, so the header's Books
  tab counts books.
- **Header place:** a page can name its header tab and crumb (`components/header/HeaderPlace.tsx`, the boards'
  `tab` and `here`); the wiki uses it for its views and for "Book / Page".
- **Deleted:** `WikiBookList`, `WikiGridCard`, `WikiSidebar` and their styles, DocArticle's wiki branches,
  the backend's `wiki_prev`/`wiki_next` and `list_book_flat`, the wiki list header and view-mode entries,
  and the wiki's page-width setting (frame pages are full width).

## 2026-11-01 — Redesign: the Post page

- **`/writing/[slug]` is the Post board, 1:1** (`components/post/*`, `styles/_post.scss`): three columns that
  collapse independently (⌘B, ⌥⌘B, or the head's toggles), the page scrolling with the window and ending in
  the footer. Left: reading progress with minutes left, the outline with read / current / ahead states,
  published date, read time with word count, topic and tag chips. Right: the series path with the parts
  this reader has finished, "Linked here" by kind, related posts with time and tags. Under the article: the
  end bar (like, copy link, share), series or previous/next navigation, and the comments in the board's look.
- **Reading pill rebuilt** (`ReadingTools.tsx`): contents (where the rail doesn't fit), copy link, print,
  zen, and the Aa panel: size, width, font, line spacing, **notes** (side / hover / end) and **ligatures**.
  It docks beside the side rail while that rail is open. Reading prefs are now parsed field by field
  (`parseReadingPrefs`), and the default width is the board's Standard.
- **Notes reworked.** Footnotes used to be rewritten into sidenotes, destroying the list at the end. Each
  reference now gets a copy of its note beside it and the list stays, so CSS alone places notes in the
  margin (when the column has room), on hover, or at the end, and switching needs no second pass.
- **`:::diagram-sequence` renders the player block**: stage, a caption line per step, Back / Next / Play /
  Restart, clickable step ticks, ← → and Space when focused. Replaces the prev/next pager.
- **Code blocks** show the file name and a language chip, in the board's frame, everywhere rendered
  markdown appears (one style for the post, the wiki and the editor). Callouts, asides, pull quotes and
  details take the board's look the same way.
- **API:** a document's detail now carries `headings` (its `h2`/`h3` outline, read with an HTML parser in
  `infra::outline`; this replaces two regex TOC extractors in the frontend), `word_count`, and each
  backlink's `kind`.
- **Shortcuts:** J / K move between sections, C copies a link to the current one, L likes; the `?` sheet
  lists them under "Reading a post".
- **Removed:** the floating like button (`Reactions.tsx`), the old reading dial and its typography panel,
  the TOC sheet, the diagram pager, the sidenote rewrite, the old comment, code-block, callout and `.toc`
  styles, and the post route's panel shell. The Articles layout setting now covers only the index.

## 2026-11-01 — Redesign: Discover

- **`/discover` is the Discover board, 1:1** on the shared page frame and rail: the "Find by meaning" head
  with passages / recall / query-time tiles, a question box, the view bar (Passages, Reading path, Map,
  Surprise me; `k`; Posts + wiki; Exclude read), the page rail, and the right panel (how these were found,
  the distance histogram, how many results are linked on the graph). Every control is a link, so each view
  is a shareable URL (`lib/discover.ts`).
- **Ask a question.** `GET /api/discover?q=` embeds the question and returns the nearest pages with the
  passage that matched, the question's words marked. Without an embedding provider it matches the words
  instead (full text) and says so.
- **Passages.** Every result carries its nearest chunk and links straight to it (text fragment). Results
  also say whether an authored link joins them to the source.
- **Map.** `GET /api/discover/map` places every embedded page by a PCA of the page vectors
  (`domain::project_to_plane`); topics are soft patches, the source is ringed with its neighbours.
- **Surprise me.** `GET /api/discover/surprise` returns a far-but-related page in another topic with the
  route that joins them ("Another" cycles), and the nearest page sharing no topic or tags with the two
  passages that say the same thing.
- **Removed:** `DiscoverInternals.tsx`, `DiscoverSourcePicker.tsx`, `ReadingPathList.tsx` and every
  `disc-*`/`path-*` rule; `/discover` is no longer a panel route.

## 2026-11-01 — Graph: empty state, layout module and perf budget

- **Empty cell** (`GraphEmpty`): fewer than three pages shows the board's two-dot preview and the shared `.k-empty` card, with live page/link counts. Replaces the one-line "Nothing published yet."
- **Failed route trace** says so ("Couldn't trace a route. Try again.") instead of showing nothing.
- **`lib/graphLayout.ts`**: seeding and the simulation step moved out of the canvas into pure, tested functions. Behaviour unchanged (checked on the real backend).
- **Perf budget** (`graphLayout.perf.test.ts`): measured 0.016 ms/step at 50 pages, 0.17 ms at 200, 3.5 ms at 1000 (a frame is 16 ms). Plain JS is well inside it, so no WASM path: crossing the boundary every frame would cost more than it saves at these sizes.
- **A failed `/api/graph` is an error, not an empty graph.** `getGraph()` returns null on failure; the Graph page shows "The graph didn't load" with Try again (`GraphUnavailable`). Discover reads `graph?.nodes ?? []`; the post sidebar card stays empty.
- Verified against the real backend (rustc updated to 1.99.1), including a traced route and the `?from=&to=` link.

## 2026-11-01 — Redesign: 403, 410 and 429

- **403 Forbidden** (Errors board): a draft's address now answers 403 instead of 404, and `getDoc` renders
  `app/forbidden.tsx` through Next's `forbidden()` (`experimental.authInterrupts`).
- **410 Gone**: `metadata.retired = { on, note?, see? }` retires a page. The API answers 410, and `proxy.ts`
  serves `/gone` with that status, because a page component can't set one. `GET /api/retired` lists them.
  `domain::Retirement` is tested (valid date, bad date ignored, off-site pointer dropped).
- **429 Slow down**: `RateLimiter::check` replaces `allow` and returns the wait; every rate-limited endpoint
  answers 429 with `Retry-After`. Subscribing while limited lands on `/slow-down?retry=N`, a live countdown.
- `ApiError::into_response` is a single match (it had an early-return block plus a second match with
  unreachable arms).
- Fixed: the root `loading.tsx` from the previous entry made missing pages answer 200; removed.

## 2026-11-01 — Redesign: Errors, States and Empty

- **Error pages are the Errors board, 1:1.** One frame (`components/status/StatusFrame`, `_status.scss`):
  eyebrow, headline, buttons and the big code on the right. Built: **404** with "did you mean", **500**
  (with the failing request when the error carries one, and a `ref`), **503** (shown when the API is
  unreachable), **401** (replaces the silent redirect when `/admin` is opened signed out) and **offline**.
  The old `e404-*` styles and markup are deleted.
- **"Did you mean" on 404.** `GET /api/suggest?path=` ranks published documents by `pg_trgm` similarity of
  the mistyped address's last segment to their titles and slugs (`domain::search::guess_from_path` is the
  tested parsing). Replaces the hard-coded suggestion list the old 404 showed.
- **Offline lists what is on the device.** It reads the service worker's page cache and names each post by
  its cached `<title>`, instead of two fixed links.
- **Newsletter screens** (States board): "Check your inbox" after subscribing (`/newsletter/check`),
  "You're subscribed" with the latest post, "You're off the list", and "That link has expired" with a form
  to send a fresh one. See ADR-046: the pages are Next routes, the backend's HTML `message_page` is gone,
  confirm and unsubscribe are JSON `POST`s, links last 24 hours (migration 0020), and unsubscribing deletes the
  address. The footer form now goes to the check-your-inbox page instead of printing a line under itself.
- **Search, nothing found** uses the Empty board's copy ("Nothing on that yet", "✦ Ask instead").
- `loadFooterSummary` moved from the footer into `lib/footer.ts`, since the confirm page needs the latest post too.

## 2026-11-01 — Redesign: the reading pages' shared kit

- **`styles/_reading-kit.scss`, ported 1:1 from `folio.css`:** the page frame (`ly-*`: head, tiles, rings,
  three-column layout, panels, list cards, stepped path), the left rail (`rail-*`, moved here from
  `_footer.scss`, plus the book card's chapter list), heroes (`hero-pn`, `h-hero`, `k-lede`), section
  headings, grids, chips, status pills, the filter bar, pagination, filter rows, tables (`k-tbl`/`k-tr`),
  post cards (`k-pc`) with the five animated topic covers (`cov-*`), and post prev/next (`k-pnav`).
  Writing, Home, Post, Topic, Series, Wiki and Projects are built on it in parallel, so it lands first.
  Naming rule (in the file's header): board prefixes that can't collide keep the board name; the boards'
  short generic names take `k-`.

## 2026-11-01 — Graph: behaviour brought up to anneal's graph

- **Interaction state machine** (`lib/graphInteraction.ts`, tested): mode, selection and route picking are one reducer instead of five `useState`s. The traced route is derived from its two ends, and a newer pick supersedes a slower answer.
- **Pick a route on the canvas** (anneal's Path mode): "Pick on the graph" and "Path from here" wait for clicks; a click on empty canvas or Esc abandons the pick.
- **Esc** clears the selection and any pick; `/graph?node=<slug>` opens on that page (a shareable link, like `?from=&to=`).
- **Zoom-aware labels:** pages with fewer than two links get a label once zoomed in, as in anneal.
- **Layout loop:** the slug→body map is built once per layout, not every frame.
- Checked in dark, light and 390 px against the board. Not exported: anneal's PNG export has no control on the board.

## 2026-11-01 — Redesign: Search (⌘K)

- **⌘K is the Search board, 1:1.** A glass palette over a blurred page: scope chips (All / Posts / Wiki /
  Code / Commands, and ✦ Ask for the owner), grouped results with match-kind pills (`title`, `tag`, `text`,
  `meaning`), a preview pane, recent searches, and a footer that says how long the type-ahead took.
  `/` and the header's search box open it; ⇥ cycles the scopes; ↵ opens, ⌘↵ opens in a new tab.
- **Four tiers, fused.** Titles and tags match as you type, in the browser, over a trigram inverted index
  (`lib/search/typeahead.ts`, fed by `GET /api/search/index` with an ETag). Full text, code and meaning
  arrive from the server (`GET /api/search`, debounced) and are merged with reciprocal rank fusion
  (`lib/search/palette.ts`). Each document keeps the strongest reason it was found.
- **Full text now covers the whole page.** Migration 0017 adds `documents.search_text`, the page's prose as
  a reader sees it, taken from the rendered HTML (directives included, code blocks and diagrams left out).
  The tsvector weighs title over summary over body, queries match word prefixes (`que` finds "queue"), and
  snippets come from the plain text. This replaced `search_snippet.rs`, which stripped markdown out of
  excerpts and is deleted.
- **Code search.** Fenced code blocks are stored per document (`document_code_blocks`, a `pg_trgm` index) and
  searched by substring, so `SKIP LOCKED` and identifiers match as written. Results show the file, the
  language and the matching line.
- **Meaning** uses the pgvector chunks already stored, and only when an embedding provider is configured.
  It is rate-limited per client (30 a minute) and best effort: the answer says `meaning: null` when it is
  unavailable.
- **One renderer version.** `RENDERER_VERSION` in `infra/render.rs`; startup re-renders the corpus once when
  it changes (`infra/rerender.rs`), so a renderer change reaches stored pages without editing each one.
  Bump it whenever rendered output changes.
- **Ports.** `DocumentLinkRepository` became `DocumentIndexRepository`: it stores what a render found, links
  and code blocks. `infra/document_index.rs` holds the Postgres adapter.
- **Shared actions.** `lib/useRunAction.ts` performs shortcut actions for both the single-key shortcuts and
  the palette's commands, so a key and its command cannot drift apart.
- **Property tests.** The frontend gained `fast-check` next to the backend's `proptest`. The
  edit-distance property found a real bug (the bounded distance could return more than `max + 1`).
- Removed: `CommandPalette.tsx`, `CommandPaletteAiChat.tsx` (now `components/search/AskPanel.tsx`),
  `_cmdk.scss`, `PostSearch.tsx` (unused), `search_snippet.rs`, and the browser's recently-visited-pages list
  (the board shows recent *searches*).

## 2026-11-01 — Redesign: the Login page

- **`/admin/login` is the Login board, 1:1.** The site's live state is on the left and the passphrase form
  on the right. There is no header or footer: `AppChrome` now takes the header as a slot and leaves it
  out on sign-in.
  - **Left:** a logo mark, "The writing desk", and a headline with today's readers. A terminal card
    shows `/api/status`: db latency, the build, readers and subscribers. Stat tiles show readers today
    against a week ago, subscribers (+ this week) and the deployed build.
  - **Right:** the brand types itself out. The passphrase field has show/hide and a real Caps Lock
    warning. A wrong passphrase shakes the field and says how many tries are left. Five dots count the
    attempts. A lock shows a callout with the time the form reopens, and lifts by itself.
- **Passphrase-only sign-in.** The site has one account, so the form asks for one secret, not a
  username as well. `POST /api/auth/login` takes `{passphrase}` and checks it against the owner's hash.
  A missing owner still verifies a dummy hash, so both cases take the same time.
- **The lock policy is a domain state machine** (`domain::login_policy`). Five wrong passphrases in a
  row lock the form for 15 minutes; a failure older than that is forgotten; a success clears the count.
  `infra::login_guard` keeps one record per client in memory. The API answers 401 with
  `attempts_left`, or 429 with `retry_after_secs` and a `Retry-After` header. This replaces the generic
  per-minute rate limit on login. The form shows what the server says instead of counting on its own.
- **`GET /api/status`:** public, non-sensitive figures for the sign-in page: db latency, readers today
  and a week ago, subscribers. It also reports the build: images now carry `BUILD_SHA` (CI passes the
  commit) and the endpoint reports its first seven characters.
- Removed: `TypewriterBrand.tsx`, the old `login-card`/`lc-*` styles and `auth-fullbleed`. Added
  `lib/auth/session.test.ts` (each sign-in outcome).

## 2026-11-01 — Redesign: the Graph workspace

- **`/graph` is the Graph board, 1:1.** A full-bleed canvas with two glass side panels floating over it.
  - **Left panel:** modes Start / Neighbours / Path (keys 1–3), Similar means (Links / Tags / Meaning),
    Colour by (topic / kind / read), and switches for all labels and hiding read pages.
  - **Right panel:** the selected page (links in/out, read time, neighbours by topic, open / path from
    here / similar by meaning), its connections, and "what looks off".
  - **On the canvas:** a find bar (`/`), panel toggles (⌘B, ⌥⌘B, canvas only), a filterable legend,
    zoom/fit/reheat/labels/clusters/full-screen controls and a minimap.
- **The canvas:**
  - It keeps the existing force simulation and draws the board's look: shapes by kind (wiki squares,
    series diamonds), label pills, selection and path rings, pulsing start halos, a flowing path dash
    and the dot grid.
  - Zoom, pan and fit are new. Fit frames the area no panel covers, and a traced route (also as a
    shareable `?from=&to=` link) frames itself.
  - On a phone the panels start closed and open one at a time.
- **"Similar means: meaning"** draws the selected page's semantic neighbours from `/api/discover`.
- **"What looks off"** lists `[[wikilinks]]` to pages that don't exist, then near-orphans.
  `build_graph` now reports these missing targets (`CorpusGraph.missing`, with a test) instead of
  dropping them silently.
- **Shared components:**
  - `styles/_kit.scss` holds the board's shared components (panel, segmented control, select, switch,
    pill, topic dot, buttons, panel toggles, stepped path), prefixed `k-`. Later pages reuse them.
  - The view logic is pure and tested in `lib/graphView.ts`.
- **CSP:** it now allows Google Fonts (`fonts.googleapis.com` styles, `fonts.gstatic.com` fonts). The
  layout loads them, so enforcing the policy would have broken every font.
- **Removed:** `CorpusGraph.tsx` and its styles (two sections of `_explore.scss`).

## 2026-11-01 — Redesign phase 2, step 1: posts move to /writing

- The writing index is `/writing` and posts are `/writing/[slug]`, as the boards have them.
  `/blog` and `/blog/:slug` redirect permanently (Next), and the apex Caddy forwards `/writing` paths
  to the blog host too.
- **One routing source per side:**
  - Backend: `domain::post_path` / `WRITING_PATH`, and `public_path_in_book` for callers that already
    know the wiki book. Feeds, the sitemap, the new-post email, analytics titles and seed data use
    them instead of `/blog/{slug}` literals. The scheduler's private copy of the routing table (with
    stale `/about`, `/now`, `/uses` cases) is gone.
  - Frontend: `postPath` / `WRITING_PATH` in `lib/cmsPages.ts` replace 20+ hand-built post URLs.
- **The post page's canonical URL** was a hardcoded `https://genuine.dev/blog/…`. It now uses
  `lib/site.ts`'s `SITE_URL`, which also replaces the duplicated, wrong-domain fallbacks in the layout
  and `robots.ts`.
- **Dev databases:** run `just seed-refresh` so stored HTML re-renders its wikilinks to `/writing/…`.
  Old links still work through the redirect.

## 2026-11-01 — Redesign phase 1c: footer v2

- **New footer, 1:1 with the Footer board** (`components/footer/`). It is rendered on the server and
  handed to `AppChrome` as a slot.
  - The site tagline, with its last word lit (RGB wave).
  - The newsletter field: `#subscribe`, the header CTA's target, logic in `lib/newsletter.ts`.
  - Reader count and publishing cadence ("about two a month").
  - Feeds and the latest post as a rail card.
  - Four link columns: Read, Explore (⌘K and `?` open overlays), the family's sites, and Elsewhere
    (profile socials, Sign in).
  - A live API status, the stack, the build commit, © and back to top.
- **Backend:**
  - `GET /api/footer` (subscribers, posts in the last 90 days, the latest post).
  - `SiteProfile.tagline`, validated at 140 characters and editable in Settings → Site.
  - `SubscriberRepository::count_confirmed`.
  - `domain::published_within` is shared by the header's "new this week" and the footer's cadence.
- **The build commit** reaches the footer through the image: the `BUILD_SHA` build-arg from CI.
- **Removed:**
  - The old `Footer`, `Subscribe` and their styles.
  - A dead second `PgSubscriberRepository` in `infra/repo.rs` (nothing used it).
- **The rail card** (`.rail-row`) and the motion partial (`.rgb`) now exist for the reading pages to
  reuse.

## 2026-11-01 — Redesign phase 1b, step 2: the two-tier header and shortcuts

- **New header (`components/header/`) on every page, 1:1 with the Header board.** It replaces `Nav.tsx`.
  - Fixed position, and it no longer hides on scroll.
  - Area pills with read-progress rings.
  - The ⌘K search field.
  - Feeds, `Aa` (reading pages), the light/dark toggle and the theme/accent picker.
  - Signed in: an edit pencil and an avatar. Signed out: Subscribe.
  - Admin: the API latency chip, notifications, New post and the avatar.
  - Tier two: crumb, pill tabs and chips.
  - A gradient scroll-progress bar whose tip changes colour, plus a skip link.
- **Backend:**
  - `GET /api/nav` (`domain::NavSummary`: published slugs per area, new this week).
  - `GET /api/navigation`, `PUT /api/admin/navigation` (`domain::NavigationSettings`, validated).
  - `domain::SeriesPlacement` is now the one reader of `metadata.series`; the graph and retrieval
    use it too.
- **Reading history** stays in the browser (`lib/readHistory.ts`). A post counts as read at 90% scrolled.
- **Named accents** (copper, teal, violet, blue, rose, gold) resolve per mode in CSS through
  `html[data-accent]`; the boot script mirrors this.
- **Settings → Navigation** (was Navbar, which now redirects) saves to the server:
  - Area order (drag or arrows), visibility and labels.
  - Header widgets: search, theme, reading, clock, pomodoro, countdown.
- **Shortcuts:** `/` search, `?` sheet, `T` light/dark, `Z` zen, `G` then H/W/S/K/G/D(/L/A/E signed in),
  `E` edit, `N` new post. The `?` sheet follows the Shortcuts board. Logic is in `lib/shortcuts.ts`,
  with tests.
- **Removed:**
  - Components: `Nav`, `MobileNav`, `ReadingProgress`, `EditButton`, `useHideNavOnScroll`.
  - Navbar widgets: cluster, search, status, theme picker, appearance.
  - Navbar settings: `navbar.ts`, presets, `NavbarPreview`, `useNavbarConfig`.
  - The status-line setting, the page-layout nav width and `_nav-chrome.scss`.
  - The kept widgets moved to `_header.scss` and the TOC sheet to `_reader.scss`.
- **Verified** in a production build against the dev database: dark, light, 390 px, signed in and out,
  admin; shortcuts tested in a browser.

## 2026-11-01 — Redesign phase 1b, step 1: the boards' token vocabulary

- Every frontend CSS custom property now uses the boards' names (`folio.css`, from anneal), so board CSS
  ports 1:1:
  - `--panel`/`--raise` (surface), `--line2`/`--line` (borders, by strength), `--fg`/`--mut`/`--dim`
    (text), `--vio`/`--grn`/`--fnc`/`--bad` (hues), and their `-bg` tints.
  - 1,787 references renamed in one pass; there is no alias layer.
- Palette data keeps its field names: the `$themes` keys, the JS swatch mirror and the stored
  custom-theme inputs.
- Rendering is unchanged, checked against a production screenshot taken before the rename.

## 2026-11-01 — Latest packages, rig 0.46 rework, faster and stronger tests

- **Every Rust and JS dependency is on its latest version, majors included.** Notable: sqlx 0.9 (dynamic SQL
  must be marked `AssertSqlSafe`), comrak 0.59, OpenTelemetry 0.33, sysinfo 0.40, rig 0.46, ESLint 10,
  TypeScript 7, Vitest 5, Mermaid 12, KaTeX 0.19.
- **rig 0.46:**
  - `infra::ai` builds one provider-erased completion model and agent (`rig-agent`). Rate-limit detection
    reads the provider status from either error shape. Tools take the new `ToolContext`.
  - Embeddings go through a `DynModel<Embedding>`.
  - `rig-postgres` is removed: `embeddings_repo::nearest_chunks` is our own sqlx query joining
    `documents`. Migration 0016 drops the now-unused `document_embeddings.document` copy, and the
    leading-space SQL workaround goes with it.
- **sysinfo 0.40:**
  - The metrics collector can fail to start; that is logged, and the System tab reports no data.
  - `load_average` (one object) and `uptime_secs` are nullable in the API, and the dashboard shows "—".
- **TypeScript 7 runs side by side with the TS 6 API**, the setup the TypeScript team documents:
  `typescript` aliases `@typescript/typescript6` for typescript-eslint and Next, and `tsc` is TS 7.
  `npm run typecheck` is the one type check (0.4 s); `next build` no longer repeats it.
- **Tests:**
  - Integration tests share one container and clone a migrated template database per test: 2.5 s
    instead of about 9 s. A new test covers `nearest_chunks` ranking and model filtering.
  - 8 property tests cover the directive scanner, argument grammar, slugs and chunking. They caught a
    real bug, now fixed: a quote inside a word (`:::callout info"Heads up"`) was silently split into
    garbage arguments and is now reported.
  - Benchmarks: `cargo bench --bench content_pipeline` (render 0.64 ms per article; directive scan
    4 µs; chunking 3 µs).
  - No tests were removed: the low-value candidates protect stored-string contracts.

---

## 2026-11-01 — CI/CD like anneal: tested images, push-to-deploy, faster builds

- **One workflow** (`.github/workflows/ci.yml`; `deploy.yml` deleted). Checks run on every push and PR.
  On master, images build in parallel, tagged `:<sha>`. `deploy` waits for every job, retags `:latest`
  and runs `deploy <sha>` on the VPS over a forced-command SSH key, then smoke-tests. Before this,
  images were pushed even when CI failed, and nothing deployed.
- **`deploy/deploy.sh`** is the only deploy path (CI and `just prod-deploy [sha]`). It checks out the
  commit, backs up, pulls, and runs `up --wait` on healthchecks. It validates a changed Caddyfile
  before recreating the gateway, and rolls back automatically when the release added no migration.
  `deploy/ssh-deploy.sh` is the forced command. `just prod-up` (building on the box) is removed.
- **Healthchecks:**
  - The backend gets a std-only `healthcheck` binary, because the image is distroless.
  - The frontend gets an internal `/healthz` route, and its image sets `HOSTNAME=0.0.0.0`; without
    that the standalone server isn't reachable on loopback.
  - Both poll every 1 s while starting.
- **The frontend image requires `NEXT_PUBLIC_SITE_URL`**: the old default silently baked in
  `https://genuine.dev`.
- **CI was red since 2026-09-28. Fixed:**
  - `cargo fmt`.
  - `npm audit`: next 16.4.3, TipTap 3.32.2, and the unused `marked` removed.
  - `cargo audit`: `cargo update`; jsonwebtoken 11 on the aws-lc-rs backend (HMAC only, drops
    rsa/p256), harper-core 3, testcontainers 0.28. `backend/.cargo/audit.toml` ignores three zip
    advisories that harper can't reach, with the reason recorded.
- **Speed:**
  - The backend Dockerfile uses cargo-chef: dependencies are a cached layer. Before, every image build
    recompiled everything (524 s).
  - The release profile uses thin LTO with default codegen units: a code-only rebuild takes 25 s
    instead of 88 s locally.
  - CI caches Next's build cache, drops the duplicate `tsc` step (`next build` type-checks), and
    builds with line-tables-only debug info.
- `scripts/backup.sh [label]` writes `backups/`, keeps 14 and is run before every deploy.
  `migrate-import.sh` and `server-setup.sh` now go through `deploy.sh`.
- Plan: harper false positives in directive blocks have been traced to the frontend's regex extraction
  (leaked fence/argument syntax, joined fields, message-regex suppression). The fix (per-field runs from
  the real parser, rule profiles, typed positions) is in IMPLEMENTATION.md §4.

---

## 2026-11-01 — Redesign phase 1a: the genuine theme family becomes the default

- New `genuine` / `genuine-light` theme family (anneal's palette), now first in the roster and the
  site fallback (`SITE_THEME_FALLBACK`); backend `THEME_KEYS`/`FAMILY_KEYS` accept it.
- **An empty site accent now means "the theme's own accent".** Before, the admin copied the dark
  palette's accent into the site setting, which is applied inline in both modes, so light mode showed
  the dark copper. Now empty is the default and each family/mode supplies its own. `valid_site_accent`
  accepts `""`, `previewAccent("")` clears the inline vars, and Settings → Theme gains a "Theme default"
  swatch. Picking a family resets to it.
- JetBrains Mono is the default code font.
- Prose gets common, discretionary and contextual ligatures without changing the font. "Ligatures off"
  now also sets `html[data-ligatures="off"]` (boot script and `applyFontSettings`), so CSS can respect it.
- Plan (`docs/redesign/IMPLEMENTATION.md`):
  - Analytics widgets are movable but not resizable, with a fixed default size per widget.
  - The split editor becomes a single WYSIWYG canvas, with Markdown as a toggle, not a pane.
  - "Replace, don't accumulate": each phase deletes the frontend and backend code it supersedes. A
    clean-code gate is added on every PR.
- Plan: rendering, parsing and search audit and decisions (one Rust renderer compiled to WASM for the
  editor, keep comrak, no tree-sitter, domain state machines, trigram ⌘K index) and a no-workarounds
  principle. New `docs/redesign/PROGRESS.md` is the handoff, including the CI/CD findings and build steps.
- `npm audit fix` applied (lockfile only); the remaining high advisories are listed in PROGRESS.md.
- Production note: the stored site theme overrides the fallback. Pick the genuine family in
  Admin → Settings → Theme to switch the live site.

## 2026-11-01 — Design: redesign round 3 (glass, calendar, notifications, build plan)

New `docs/redesign/IMPLEMENTATION.md`: maps every board to routes, existing components and backend work
(series record, read depth, chunk embeddings for Discover passages, review links, notification kinds, email
templates), lists removals and a five-phase build order. Mockup additions: frosted glass on every floating
surface; site-wide theme-family and accent picker in the header; skip link and card focus rings; publishing
calendar (anneal's calendar), notifications panel (anneal's), email templates, first-run and empty states;
headline counts aligned with the dev seed (14 posts). Fixed two more class collisions (`.sel`, `.tg`).

---

## 2026-11-01 — Design: redesign round 2 (light mode, analytics, reader and author features)

Site-wide light/dark switch; keyboard shortcuts and a `?` sheet in the browser build; fixed header with a
colour-revealing scroll bar and pill tabs; animated topic covers on article cards; analytics rebuilt as a fixed
layout (Readers in anneal's widget language, Server identical to anneal's, plus a latency widget); new boards for
reader features (highlights, what changed, series completion, feeds), author tools (review links, content
health, goals, social card, import), phone views for graph/discover/library/analytics, and a redesigned footer.
Fixed: class-name collisions, lost code indentation, nested links on the wiki shelf, unnamed controls.

---

## 2026-11-01 — Design: full redesign mockup in anneal's design system

New `docs/redesign/` (design only, nothing implemented): 28 boards covering
every public page, the admin side, a block (WYSIWYG) editor replacing the
markdown editor, the graph and Discover, error pages, proposed new features
and a full component kit. Opens in a plain browser (`index.html`, standalone
`support.js` runtime, `bundle.py` regenerates `dc-files.js`). They share
one stylesheet (`folio.css`) built from anneal's tokens and components plus
genuine.dev's callout, aside, rail, reading pill and theme families, so the
whole UI follows one system. It merges pages (archive into All writing, tags
into topic pages, one admin Library) and keeps Discover separate from the
graph. Also found that Inter has contextual ligatures the reader never turned
on. Live canvas and open questions are in `docs/redesign/README.md`.

---

## 2026-09-27 — Plan: v5 blog pages, genuinebasil.dev family look, GitHub comments

New `docs/BLOG-PAGES-PLAN.md` (planning only, nothing implemented). Adopts six
pages from the v5 mockup (`docs/mockups/blog-mockups-v5/`): series index (2a),
series detail with per-device reader progress (2b), archive by year (2d),
newsletter states (2e), end-of-post like + comments (2g), topic page (1d).
Step 0 aligns the blog's tokens, type and header with the apex and anneal so
the pages are styled once. Comments move from the self-hosted table to GitHub
Discussions (native render recommended over giscus; open decision). Also
records gaps found on the way: newsletter confirm/unsubscribe are mutating
GETs with no token expiry, and series identity is a name string in
`metadata`.

Also `docs/mockups/blog-mockups-v6/`: every public page and the admin redrawn
in the genuinebasil.dev family look (Space Grotesk + JetBrains Mono, cool
near-black ground with a faint grid, mono section labels with a rule, dot mark +
`blog.genuinebasil.dev` brand, teal as the blog's key colour), each in dark and
light. Public: home (latest post as the hero, list below), articles, post
reader, end of post, series index/detail, topic, tags, archive, search, wiki,
graph, discover, newsletter, 404/offline. Admin: sign in, content, editor,
series, topics, analytics. Shared tokens live in `family.css`; chart colours
(`--c1..--c4`) were checked for colour-blind separation in both themes. This is
the visual target for the plan's step 0.

Revised the same day: the tags index is dropped (topics cover it); the home
hero previews the latest post's sections instead of a code excerpt; articles
gains a grid view; Discover follows the current page's layout (neighbours +
reading path, with its measurement panels); 404 and offline read as compiler
diagnostics; sign-in shows a trace of the real auth flow; search gets a
passage preview pane; wiki and graph lose their sidebars. The admin is reworked
around a top tab bar and a bottom status bar (no sidebar), with a new Overview,
and the editor keeps its IDE layout (file tree, tabs, toolbar strip, status
bar, meta/outline/diag/history panel) in the new tokens. `index.html` browses
every page locally.

## 2026-08-27 — Doc: logical document grammar v3 for the CRDT WYSIWYG editor

New `docs/DOCUMENT-GRAMMAR.md`. Folds every `:::` block directive
(`infra/render.rs`, `frontend/lib/directives.ts`) into the Notion-style block
model as first-class `BlockKind`s: callout/aside/quote/details, the structured
collections (timeline, cards, grid, signals, accordion, tabs, comm-table,
stack, meta-pills, footer-links, uses-section), diagrams, and the portfolio/now
page-composition blocks.

Design choices worth noting: every `Block` **and every repeatable sub-item**
(timeline entry, card, tab, decision, table row, column, pill) carries a stable
`BlockId` so concurrent insert/reorder/edit merges; item bodies are `Block*`,
not flat escaped text, so any kind nests anywhere; no page-type gating; view
state (collapsed, active tab, current step) stays out of the model. Includes a
grammar-construct → CRDT-primitive table and the semantic invariants the EBNF
can't express (table row arity, `Current`/`Open` uniqueness, dynamic blocks as
read-only projections). Linked from `docs/INDEX.md`.

## 2026-08-10 — Fix: spaces were untypeable in timeline and icon-card fields

Typing a space into a title or description did nothing. The editor round-trips
model → serialize → parse on **every keystroke**, and the parser `.trim()`ed
each field — so a space, which is always *trailing* at the instant it is typed,
was deleted before the next letter arrived.

Three places were doing it, and the last one is the subtle one:

1. Fields were trimmed after splitting on `|`.
2. Each line was trimmed before splitting, taking the last field's space with it.
3. Trailing *empty* fields were dropped with a regex over the joined string,
   whose `\s*` also ate a real trailing space in the description.

Replaced with an exact inverse of `join(" | ")`. The padding is asymmetric —
joining adds a leading space to every field after the first and a trailing space
to every field before the last — so stripping one from each side unconditionally
still ate the author's own space in the final field, which is exactly where a
description lives. Empty trailing fields are now dropped by value, never by
regex over the joined line.

`lib/directives.test.ts` is new and asserts the round trip directly: 8 tests,
including a trailing space mid-word, a trailing space in the last field, and the
legacy `YEAR Title — description` form still parsing.

---

## 2026-08-10 — Reading paths follow the whole chain; routes are drawn

**A traced route was claiming hops the canvas never showed.** A semantic hop is
computed server-side and has no edge in the corpus graph, so the readout said
"3 hops" over a blank canvas. The route is now stroked directly — solid for a
written link, dashed for an inferred one, the same distinction the legend makes.

**Reading paths follow sequence edges transitively.** Part 5 showed only part 4;
it now lists parts 1–4 in order, because a reader arriving at part 5 wants the
whole chain. When the chain is longer than the budget it keeps the parts nearest
the destination — the context the reader is missing right now. The authored
chain is also taken *before* set cover gets a say: dropping part 3 from the path
to part 5 leaves a gap no ranking justifies.

**Paths now show what comes after** — the same sequence edges read forwards,
capped at three, presented as a footnote to the path rather than a second list.

**Picking a page in the rail keeps the mode.** Choosing another article while
reading a path bounced back to neighbours.

The mode bar's square buttons carry the instruction beside them ("trace nodes —
click two"), the readout drops the algorithm name and leads with the hop count,
and it aligns to the left column instead of floating against the canvas. The
topic legend only gives up height once a route is actually on screen, so path
mode and structure mode look identical until there is something to show.

---

## 2026-08-10 — Graph overlay modes

The shortest-path trace became a **mode bar** across the top of the canvas,
matching `marginal/docs/ui-mockups/graph-algorithms.html`: pills, one active,
inverted like the index filter chips rather than introducing a second accent.
`Structure` is plain exploration; `Shortest path` picks two pages by clicking
them. Components, cycles, blast radius, wavefront and topology belong in this
bar as they are built — they are **absent rather than disabled**, since a button
that never becomes enabled is a promise the page cannot keep.

The bar owns the top of the canvas, so the filter box, topic legend and node
detail panel all start below it instead of competing for the corners.

---

## 2026-08-10 — Semantic six degrees on /graph (Phase 16.3)

*"How are these two pages connected?"* — click **Trace a route**, then click two
pages on the canvas. Everything off the route dims; a readout names the
algorithm, shows the chain inline, and reports the hop mix (ADR-040).

**Dijkstra, not BFS**, because the edges are not equal. An authored `[[wikilink]]`
costs 1000, a shared tag 2000, and a semantic edge `1000 + distance × 4000` —
always dearer than a link, so a written route wins when one exists, while a
near-identical pair can still beat two hops. Similarity edges form a k-NN graph
at k=6: too high and everything is two hops from everything, which is what
unweighted threshold edges do to a graph.

Centroids load in one query and the k-NN runs in-process — forty-odd pgvector
queries to build one graph would cost more than the arithmetic here. With
nothing embedded it still runs over authored links alone and says so.

UI follows `marginal/docs/ui-mockups/graph-algorithms.html`: algorithm named,
answer as one chain, cost line underneath. Endpoints are picked by clicking the
canvas rather than from dropdowns. `?from=&to=` traces on load, so a route is a
link you can send someone.

Also: `/discover`'s `k` dial is hidden in reading-path mode. It is the recall
control for the vector search, and a path's length is bounded by how many pages
actually link to the target — leaving it visible implied a lever that does not
move.

---

## 2026-08-10 — Reading paths on /discover (Phase 16.4 + 16.5)

*"What should I read before this, and in what order?"* — a second mode on
`/discover`, sharing its picker and its explain-the-method panel. No new route
(ADR-039). Greedy set cover picks **which** pages, topological sort picks the
**order**, and every step says whether the author ordered it or PageRank did.

Three bugs the implementation surfaced, each caught against real content:

- **Tag edges made the paths nonsense** — the path to a parser post proposed
  *Raft leader election*, because both are tagged `rust`. Shared tags are now
  excluded: they mean two pages are *about* similar things, which is the
  neighbours question, not this one.
- **Later series parts appeared as prerequisites** — the graph stores edges by
  unordered pair, so part 4 turned up in the path to part 3. Sequence edges are
  followed backwards only now.
- **Series and wiki store direction in opposite conventions** (earlier→later vs
  child→parent), so reading `from`/`to` directly ordered series right and wiki
  backwards. One `sequence()` helper normalises both.

Set cover also runs cover-then-fill: a pure minimum cover picks part 2 alone for
a three-part series and calls it done, which is correct and useless.

`GET /api/paths/{slug}?steps=n`, `steps` clamped 2–12 since the cover loop is
quadratic in the neighbourhood. 9 new domain tests.

---

## 2026-08-10 — Weighted PageRank sizes the graph (Phase 16.2)

`/graph` sizes nodes by PageRank instead of degree. Degree says *many things
touch this*; rank says *important things touch this*.

**The weighting is the whole point.** On an unweighted undirected graph a random
walk's stationary distribution is exactly proportional to degree — PageRank
would restate the number it is meant to improve on. Edges are weighted by kind
instead: an authored `[[wikilink]]` 1.0, a wiki chapter or series step 0.7, a
shared-tag edge 0.25. Tag edges are 64 of 97 here, so at full strength the
weakest, least deliberate signal would have decided the ranking.

It works out on the real corpus: "Memory ordering in practice" (degree 5)
outranks three parser posts with degree 7, because its edges were written rather
than inferred.

Power iteration with damping 0.85, dangling-node mass redistributed uniformly
(otherwise the scores stop being a distribution), and a convergence test on the
L1 delta rather than a fixed pass count — convergence is a property to check.
Node *area*, not radius, tracks rank, so twice the rank looks twice as big.

2 new tests: ranks sum to 1 with isolated pages present, and an authored link
outranks a shared tag at equal degree.

---

## 2026-08-10 — Graph shape: components and cycle rank (Phase 16.1)

`/graph` reports **islands** (β₀, connected components) and **loops** (β₁,
`edges − nodes + components`) alongside its page and connection counts. The
corpus reads 47 pages · 97 connections · 8 islands · 58 loops — the last two
say what the first two cannot: how many separate bodies of writing there are,
and how densely the largest one is cross-linked.

Components come from union-find rather than a BFS: the edges are already a flat
list of pairs, so building an adjacency map to walk would cost more than the
near-constant-time unions. `find` is iterative with path compression — recursion
there would make stack depth a function of the corpus.

Shown as "8 islands / 58 loops" rather than "β₀ / β₁": the count is the fact,
the symbol is only notation for it. 4 new domain tests (isolated pages, a chain,
a triangle, two clusters).

---

## 2026-08-10 — Roadmap: Phase 16, corpus intelligence

Reviewed `~/projects/marginal`'s roadmap for features this project can actually
reach and added the eight that survived as **Phase 16** in `docs/ROADMAP.md`.
The filter: each one runs on `domain::graph` (ADR-032) and the pgvector index
behind `/discover` (ADR-033), needing no new store, service or schema.

PageRank + β₁ first (pure functions in `domain::graph`, and TextRank OG cards
reuse the same iteration); weighted-Dijkstra "semantic six degrees" as the
flagship; reading order + minimum reading set sharing one new `/paths` page;
bridge suggestions and a near-duplicate warning as admin-only authoring aids.

Two judgements recorded against copying Marginal directly: its SimHash + LSH
machinery solves an O(n²) problem we do not have at ~50 documents (a direct
cosine scan over the embeddings we already store is ~1,200 comparisons), and
its edge-inference caveat for reading order is weaker here because series
`part` numbers and wiki chapter order are already authored prerequisite edges.

Explicitly rejected as out of scope for a single-author modular monolith: CRDT
collaboration, session routing, sagas, API gateway, wasmtime plugins,
spaces/RBAC, k8s. Comments, reactions, notifications, newsletter and analytics
are already shipped.

---

## 2026-08-10 — Admin rows tint on hover; landing takes the wide measure

The admin content list dropped its 3px topic strip. The row publishes its topic
colour as `--item-acc` and shows it on hover instead — the same way every public
list row works, and it stops spending a permanent colour channel on information
you only need while looking at that row.

The landing page now defaults to `wide` rather than full bleed: it leads with
prose and a card grid, both of which want the same measure the article index
uses.

---

## 2026-08-10 — Admin list view: opt-in multiselect, bordered table

**Selection is off by default**, behind a `☑ Select` toggle in the toolbar. A
checkbox in every row made the content list look like a form to process rather
than content to read, and bulk actions are the rarer job. Turning it off (or
switching to grid, which has no selection) clears the selection with it.

**The bulk bar is sticky** — the one thing it must not do is scroll away while
you're picking rows down a long list — and its "Clear" became "Cancel", which
also leaves select mode, since that's what you actually want after a bulk action.

**The table is one bordered card** with the mockup's metrics (12px/18px head,
16px/18px rows, mono 10.5px column labels), matching the grid cards it toggles
with instead of sitting bare on the page ground.

---

## 2026-08-10 — About content seeded; editor learns the new directives

**The About page is seeded with the new directives** — `:::icon-cards accent`
for Currently, the pipe timeline with icons and a `current` entry, and
`:::icon-cards` for Focus areas. `ABOUT_MD` in the seed carries it, and the
stored document was re-saved through the real save path so its cached
`body_html` matches.

**The editor understands both.** `lib/directives.ts` was still parsing timelines
with the old `YEAR Title — desc` rule, so a pipe entry landed *whole* in the
title field and the icon/current fields were silently dropped on the next save.
It now detects the pipe form the same way the renderer does, round-trips icon
and `current`, and always serialises the pipe form (the only one that can carry
them). `icon-cards` gained a structured editor too — icon picker, title,
description, and an accent toggle — instead of falling back to raw source.

**Icon wells match the mockup exactly**: 38px in the timeline, 34px in a focus
card, 36px in the accent card, each a fixed square that can't stretch. The
accent card also takes its own padding, radius and gradient wash — the
difference between it and a focus card was never only the tint.

**Card titles sat below their icons** because these render inside `.prose`,
whose `h3`/`p` rhythm applied inside a flex row. Scoped resets now outrank it.

**Index gutters unified.** `/blog`, `/projects` and `/series` used a 20px list
gutter while `/wiki` — which fell through to the padded shell, because
`AppChrome` matched `/wiki/` *with a slash* — took the page gutter *and* the
list gutter. The list gutter is now `--gutter`, and the `/wiki` index is a panel
page like its three siblings.

---

## 2026-08-10 — About sidebar to the mockup

The rail is a 260px column separated by whitespace instead of a bordered,
filled panel — one page with a column of context, not two panels docked
together. 64px avatar, 24px/700 name, the meta badges stacked as labelled rows
rather than a wrapped pill row (reading them down a column is what makes the
label/value pairing legible), and "On this page" taking the left-rule treatment
with the rule only under the active item.

The five-colour divider went: the page carries one accent now, and a rainbow
rule above the skills list was the loudest thing on it.

Two fixes the restyle exposed:

- The shell had been getting its left inset from the rail's own border and
  surface fill. With those gone the avatar sat on the viewport edge, so the
  shell owns the gutter now.
- `data-prose-width` (default `wide`) set `.about-right { max-width: none }`,
  which is *no* measure rather than a wider one. The about page is prose; the
  width preference chooses which measure it gets, not whether it has one.

---

## 2026-08-10 — `:::icon-cards`, about-page sections, admin top

**`:::icon-cards`** (ADR-038) — `icon | Title | Description` per line, rendering
a stack of cards; `:::icon-cards accent` tints the icon wells with the page
accent, which is the only difference between the about page's single "Currently"
card and its run of "Focus areas" cards. Shares `:::timeline`'s icon vocabulary,
extended with `chip`, `network`, `clock`. An unknown icon is reported and the
card still renders. 3 new tests.

**About page main column** — section headings now run a hairline out to the
column edge, and the opening paragraph is set as the page's thesis with the one
after it as context.

**Admin content top** — search moved to its own full-width row; Series,
Comments and Settings became navigation chips beneath it; the toolbar keeps only
`+ New` (now the single filled control) and Log out. The stat cards stay — on the
public indexes they were a filter whose name wasn't on the control, but here
published/drafts/scheduled is the axis an editor actually works along.

### Authoring note

The about page is CMS content, so its new look needs the document to use the new
directives:

```
:::icon-cards accent
clock | Currently | Mastering full-stack Rust by building everything myself.
:::

:::timeline
2026 | genuine.dev | Built this site, started writing weekly. | home | current
2025 | NotiQ | Distributed notification platform in Rust. | work
:::

:::icon-cards
chip | Systems programming | Lock-free concurrency, memory models, OS interfaces.
network | Distributed systems | Consensus, gossip, consistent hashing, backpressure.
shield | Offensive security | SSRF, IDOR, logic bugs; active bug-bounty hunter.
:::
```

`body_html` is cached at save time, so **re-saving the document is what applies
any of this** — including the timeline's new markup for existing entries.

---

## 2026-08-10 — Rich timeline directive, topic-tinted rows, Discover rail fixes

**`:::timeline` gained a rich form** (ADR-037): `2026 | genuine.dev | Built this
site. | home | current` — icon and current-entry marker, alongside the original
`YEAR Title — description`, which still renders. Icons come from a fixed set
(`home`, `work`, `layers`, `book`, `shield`, `terminal`, `flag`, `star`); an
unknown one reports a diagnostic naming the valid set and still renders the
entry. The first entry is highlighted unless another is marked `current`, so an
existing timeline gets the highlight without an edit. 5 new renderer tests.

Note: `body_html` is cached at save time, so a document written before this
change keeps its old timeline markup **until it is re-saved**.

**Saving a theme now ends any navbar preview.** Session variant beats site
family by design, so once the navbar picker had been used, saving in
Settings → Theme changed nothing visible for the rest of the session. Saving is
the decision the preview stands in for.

**Series, wiki and project list rows** were still hovering in the section accent
— `--item-acc` had only been set on article rows and on grid cards.

**Discover's left rail**: `.disc-rail-h` had no style rule at all, so "Discover
from" sat on the filter box's top edge; and the list's 14px top fade mask was
eating the first group header ("ARTICLES · 29"), which read as half-hidden
behind the filter box. Both ends of the mask now have clearance.

**Header spacing regression** — `.page-header { margin-bottom: 0 }` was fine for
index pages, which re-add their own, but left every other `PageHeader` user
(Discover, Graph, tags, admin settings) with its title on top of the next
element.

---

## 2026-08-10 — One filter row, navbar width setting, Marginal light

**Index headers collapsed to a single filter row.** Topics and tags were two
rows of chips (20 of them on /blog); they're now ranked together by how many
posts carry them and rendered as one row of six plus "+N more", matching the
mockup. A facet that is a topic filters by topic, the rest filter by tag —
selecting one clears the other axis, since two filters at once is a state a
single row can't show. Ranking prefers the topic when a name is both.

**The index title was silently 20px.** `.list-page-top .ph-title` carried a
compact override that outranked the shared 30px/700 rule — the same
specificity trap as the table columns. Index and admin tops now use the shared
size the mockups lead with; only spacing stays tightened.

**Navbar width joined Settings → Layout.** The bar still spans the viewport;
its *contents* take full / wide / narrow so they line up with the page beneath.

**`marginal-light`** — the family gained its light variant: the same violet key
on a warm-neutral ground, with the accent darkened (`#8b7bf0` fails contrast on
near-white) and the greys keeping the dark variant's violet bias. Registered in
`$themes`, `THEME_PRESETS`, the labels map, the swatch mirror, `color-scheme`,
and the backend's `THEME_KEYS` — as a *variant*, not a family, so the mode
toggle switches between the two rather than listing both.

---

## 2026-08-10 — Per-page width settings, the `marginal` theme, mockup-matched headers

**Admin → Settings → Layout** (new). Each surface picks its own width — full
bleed, wide (1440px) or narrow (1120px), centred. Defaults: articles, series,
projects and wiki centre; landing, about, graph, discover and admin run full
bleed. The editor isn't listed — its file tree, document and inspector are one
three-column instrument. Supersedes ADR-035's hard-coded route list.

**`marginal` theme family** — the palette the UI/UX mockups are drawn in: a
near-black ground (`#0f0f13`), barely-separated raised surfaces, violet accent
(`#8b7bf0`). Its semantic hues come from the mockups' own topic colours, so a
card tinted by topic renders the same there and here. Dark-only. Registered in
the SCSS `$themes` map, `THEME_FAMILIES`, the swatch mirror, and the backend's
`THEME_KEYS`/`FAMILY_KEYS` validation.

**Header type matched to the mockups** — `.ph-title` 24px/500 → 30px/700, and
the eyebrow is faint rather than section-tinted. `PageHeader` lost its `accent`
prop: section colour is already carried by `--section-acc` on the shell and by
the active nav link; the eyebrow was saying it a third time.

---

## 2026-08-10 — Site-wide centred measure

Every page now caps its content at `--panel-w` (1120px, the mockups' `.wrap`)
and centres it, instead of stretching edge-to-edge on wide displays. Three
routes opt out, because width *is* their content: `/graph` (a force-directed
canvas), `/discover` (a three-pane comparison), and the admin editor (file tree
+ document + inspector at once). `AppChrome` marks the difference with a
`panel-centered` class; `main.shell` pages take the same measure.

---

## 2026-08-10 — Index pages: the Marginal list/grid UI/UX pass

Applied `docs/mockups/marginal-uiux/articles-list-grid.html` across every index
(ADR-035). Source mockups are now checked in under `docs/mockups/marginal-uiux/`
with a README recording intent and the deliberate deviations.

**Headers.** Stat squares cut; a full-width search field takes their place, with
filter chips carrying the counts underneath. Sort moved out of the header into a
meta row beside the result count and view toggle. **/projects, /series and /wiki
gained search** — they had none.

**Cards and rows, one spec.** 12px radius, 20px padding, 10px internal gap; the
full-width `.fc-bar` replaced by a 6px topic dot beside the topic name; a
breadcrumb path (`articles / rust / lru-cache-arena`) where a bare slug used to
be; bordered meta footer. List rows at 18px padding on `1fr/140/100/70`, accent
bars dropped (the topic column already carries that colour).

**Hover follows the item, not the section** — a new `--item-acc` custom property
set per card/row/hit, so a row's hover colour is its own topic's.

**Searching state** — results beside a link-graph panel built from `/api/graph`:
centres on the top hit, follows whichever result you hover or focus, names what
it's centred on, and gives each neighbour's reason from its edge kind. Documents
with no edges say so.

**Landing page** — selected projects became one container with hairline rows and
a 6px accent dot, replacing three separately bordered cards.

### Fixes found along the way

- **Every correctly tagged code block reported "missing language."**
  `untaggedFenceLines` matched any bare ``` line, which is how a tagged block
  *closes*. Replaced with a fence scanner that tracks open/close state per
  CommonMark; 4 regression tests.
- **The publish modal could not be closed with enough warnings in it.** `.modal`
  had no height cap and `.modal-body` didn't scroll (only the `modal-wide`
  variant did), so a tall modal overflowed both viewport edges inside a fixed,
  centred `.modal-bg` with no scrollable ancestor — head and footer unreachable.
  Capped to `100dvh - 48px` with a scrolling body for all modals.
- **Mobile table column widths silently stopped applying.** Raising the desktop
  selectors' specificity to beat `_admin.scss` pushed them past the phone
  overrides too; both now compound the same classes.

---

## 2026-08-10 — Navbar rebuilt flat, and fully configurable from admin

**One control family.** Section links, icon buttons, search and the admin entry are
now the same height with the same corner (`--nav-ctl-h` / `--nav-ctl-r`), instead of
6px pills next to a 100px tray capsule containing 50% circles. The bar reads simpler
while carrying exactly what it carried before.

**The collapsible widget tray is gone** (ADR-034) — widgets sit directly in the bar.
`NavbarTray.tsx` and its open/close state machine are deleted, every widget's
`*Compact` variant merges into its single form, and `trayWidgetIds`/`collapsedWidgetIds`
become one `widgetsForSide`. `NavbarThemePreview` + `NavbarThemeCompact` become
`NavbarThemePicker`, a swatch trigger opening the same family/accent rows in a flyout
that opens leftward so it can't run off the viewport edge.

**Admin → Settings → Navbar rebuilt** around what's now configurable: a layout block
(link style ghost/outline/boxed, density, corner radius, dividers, hide-on-scroll,
admin entry as button/link/hidden), per-section enable + reorder + custom label, and
per-widget side/order/in-admin/on-narrow. Dropped the two columns that described the
tray ("shown in", "rail"). Added a live preview strip: flat, every enabled widget
spends real bar width, so the cost of enabling one should be visible as you enable it.

**Config migration is automatic** — `readNavbarSettings` fills absent fields from
defaults and range-checks each enum, so settings written before this change load fine.
11 new tests in `lib/navbar.test.ts` cover the selectors, the label fallback, the
section aliases (`/now`, `/uses` light up About) and the legacy-settings path.

---

## 2026-08-08 — `[[wikilinks]]`, backlinks, `/graph`, and `/discover`

Ported the two surfaces from `marginal`'s UI mockups (`docs/ui-mockups/graph.html`,
`discover.html`) onto this project's real data and design tokens. ADR-032 and
ADR-033 carry the reasoning; the short version:

**Wikilinks + backlinks (ADR-032).** `[[slug]]` / `[[slug|label]]` in markdown, via
comrak's own wikilinks extension rather than a regex pass — so `[[…]]` inside a code
span or fence stays literal, which a post about the syntax needs. A new `LinkTargets`
port resolves a slug to a URL through `domain::public_path`; an unresolved link renders
as a non-clickable stub plus a diagnostic, because in a garden a forward link is a plan,
not a break. New `document_links` table (migration `0014`) stores the target **by slug,
not by foreign key**, so a link can exist before its target does — and the graph's
join-by-slug picks the edge up the moment the target is written, with no backfill.
`SaveDocument` re-renders a slug's referrers when that slug is *created*, which is the
only moment their cached HTML can become wrong. Every document page now shows "Linked
from".

**`/graph`.** Force-directed map of the published corpus: seeded layout, **alpha decay**
(the simulation cools to a stop and reheats on drag or filter, instead of burning a core
on a settled picture), drag, `/` filter, click-to-focus neighbourhood, topic legend and
edge-kind legend as toggles, node radius from degree. Four edge kinds derived in
`domain::graph` — authored link > wiki chapter > series order > shared tags, strongest
wins per pair. Tag edges need **two** shared tags: one is near-universal in a focused
blog and draws a complete subgraph that hides the structure. Labels are placed
highest-degree-first with collision rejection, since article headlines are far longer
than the short page names the mockup assumed.

**Search results** got the treatment marginal's `search.html` uses and this site
didn't have: `ts_headline` excerpts with the matched terms highlighted, plus the hit's
location in the corpus ("Wiki · rust-interview-prep", "Series · …"). Matches are
delimited with control characters rather than `<mark>` tags, so the frontend renders
real elements and never has to `dangerouslySetInnerHTML` a string built from document
content. Excerpts are cleaned of markdown noise (`infra::search_snippet`), and
directive/fence lines are stripped in SQL before extraction so a fragment can't start
mid-`:::callout`. The index keeps its table — a date-ordered corpus is what a table is
for — while results lead with the excerpt, which is what a result is for. Table rows
also gained real anchors, so cmd-click and "open in new tab" work.

**Footer placement** made consistent: the shell follows the layout, not the URL depth.
Pages with a full-height sidebar rail use the panel shell (no footer); everything else
keeps the footer. `/wiki/[book]` and `/wiki/[book]/[slug]` render `DocArticle` behind a
`WikiSidebar` and were the last rail pages still being served the footer shell. `/graph`
joined the panel routes too, so the canvas gets the viewport instead of leaving a
footer's worth of padding below it.

**`/discover`.** Semantic neighbours from the existing pgvector HNSW index, keyed off a
document's own stored chunk vectors (so no embedding-provider call at query time). The
panel beside the results reports what the search *measured*: `ef_search`, both timings,
the distance distribution, the exact ranking with the cut visible, and **recall@k
computed per request** by re-running the same query with index scans disabled — which
makes that answer exact by construction. Deliberately not the mockup's in-browser HNSW
animation: there's a real index here, and a JS reimplementation of it could drift from
the thing actually serving the results. Falls back to tag overlap, and says so, when no
embedding provider is configured. Left rail picks the source from the whole corpus
(articles, projects, wiki), so Discover runs from any page. `/discover` joins the
existing `panel-fullbleed` routes: it's a three-pane page, and its columns only line
up with each other if the shell hands them one fixed height to divide — each pane
scrolls its own overflow, with faded edges standing in for the hidden scrollbars.

Seed corpus gained real wikilinks across posts and wiki chapters so the dev graph has
authored edges, not just inferred ones. 4 new repo integration tests, 8 renderer tests,
8 graph-rule tests, 4 save-path tests.

## 2026-07-27 — "Caching algorithms in Rust" series, part 1 (LRU)

Seeded a new long-form post (`lru-cache-arena-not-rc-refcell`, ~24 min) as part 1
of a new series, `Caching algorithms in Rust`. Angle is deliberately not a
how-to-implement-LRU tutorial: it's why Rust's ownership model rejects the
doubly-linked list the algorithm implies, what an arena buys and costs
(`Rc<RefCell>` vs indices, `Option<usize>` layout, key duplication), the three
bugs that surface along the way (`E0507` on `&mut`, the `Entry` borrow that
blocks eviction, the `detach` head/tail repair that fails silently), why `get`
takes `&mut self` and what that does to your locking strategy, and
invariant/property testing as the only thing that catches the silent bug.
Closes by setting up ARC as part 2.

## 2026-07-26 — Server migration + setup scripts

Added `scripts/server-setup.sh` (bootstrap a fresh Ubuntu box: Docker + compose,
firewall, swap, unattended-upgrades), `scripts/migrate-export.sh` (bundle
pg_dump + uploads + .env), and `scripts/migrate-import.sh` (restore onto a new
box, loading the DB before the backend starts). Exposed as `just prod-export` /
`just prod-import`, with a "Migrate to a new server" runbook in docs/INDEX.md.

## 2026-07-25 — Cmd+K: "Admin login" action when signed out

"Open admin" only appears once signed in, leaving no palette route to the login
page. Added an "Admin login" action (→ `/admin/login`) shown only when signed
out, the mirror of "Open admin".

## 2026-07-25 — Fix: PWA + custom fonts broken in prod (standalone image missing public/)

Next's `output: standalone` doesn't bundle `public/`, and the frontend
Dockerfile's runtime stage only copied `.next/static`. So `/sw.js`, `/icons/*`
and `/fonts/*` 404'd in prod — the service worker never registered, the
manifest's icons were absent (failing PWA install), and custom fonts fell back
to system. Added `COPY --from=builder /app/public ./public`.

## 2026-07-25 — Fix: wiki "back to book" link + chain prev/next across books

"Back to book" was the footer's missing-previous fallback, so it only appeared
on a book's root chapter — the one page it linked to itself. It's now a
persistent full-width link on every chapter except the root. Chapter prev/next
also chains past a book's edges: the first chapter's "Previous" steps into the
previous book (or the wiki index), and the last chapter's "Next" into the next
book (or the index), via a new `adjacentWikiBooks` helper.

## 2026-07-25 — Fix: public content-list tables on mobile (series/articles/projects)

Hid the muted status tick (meaningless on public lists — always muted, and it
floated as a stray line beside tall wrapped rows) so the topic accent bar sits
flush against the text, and widened the meta columns so "compilers"/"8 parts"/
"20 min" stop wrapping onto two lines.

## 2026-07-25 — Fix: mobile admin settings nav chips overlapping/clipping

The mobile section chips inherited `.ts-an-item`'s `margin-inline: -10px` (a
desktop-rail affordance), which made the wrapped pills overlap and clip their
labels. They now use a dedicated inline-flex pill class with no negative margin.

## 2026-07-25 — Hidden scrollbars + mobile analytics dashboard

Scrollbars are now hidden (content still scrolls) on the widget bodies and the
editor writing pane, for a cleaner surface. The analytics widget grid was
hard-coded to 4 columns; below 640px it now collapses to a single stacked column
with drag/resize disabled (mobile edits aren't persisted, so the desktop
arrangement is preserved), and the chrome (toolbar, window bar, range buttons,
subtabs, log filter) wraps/scrolls instead of overflowing.

## 2026-07-25 — Fix: widget scrolling, donut overlap at small sizes, donut space usage

Grid widget bodies were flex children with `min-height: auto`, so tall content
grew the body and spilled out of the `overflow: visible` widget with no
scrollbar; `min-height: 0` + `overflow-y: auto` + `overscroll-behavior: contain`
makes them clip and scroll. Same latent bug in the editor writing pane
(`.tt-content` `min-height: unset` → `0`). The donut was sized by width with
`aspect-ratio`, so at short heights it overlapped the footer — now width-clamped
(84–156px) with a floor, and the widget fills-or-scrolls via `min-height: 100%`.
The donut legend drops its max-width to fill the space to the donut's right and
distributes its rows to fill vertically. Top-lists use `safe center` so long
lists in short widgets stay reachable.

## 2026-07-25 — Fill widget empty space + richer log detail drawer

Donut widgets gain a derived-stats footer (total, category count, top slice);
Load Average gains a 1-min load-history sparkline; Latency percentile rows and
the Memory/Swap and New-vs-Returning splits distribute to fill their height
instead of floating centred with dead space. Log rows reveal more on click:
latency percentile position, request category (API/page/feed/asset), HTTP
method semantics (safe/idempotent), and a copy-summary button.

## 2026-07-25 — Fix: donut centre label readability + fill empty space in System widgets

The donut's centre value (e.g. "62.1 GB") was wider than the ring's inner hole
and spilled behind it — the label now sizes to fit its length. Enlarged the
donut (160→210px) so it fills the widget, and the Disk I/O / Network In/Out rows
now grow to fill the widget height instead of two thin charts pinned to the top.

## 2026-07-25 — Richer analytics: latency percentiles, method breakdown, Datadog-style logs

**Overview:** new "Latency percentiles" widget (p50/p90/p95/p99, scaled to p99 so
the typical-vs-worst-case gap is legible) — backed by extending the existing
`request_metrics` percentile query, no extra round trip. New "Requests by method"
widget from a new `method_breakdown` query on `request_logs`, rendered via the
existing donut/list `Distribution` component. Top Paths / Top Referrers now show
the path as a secondary line under the title; Top Paths returns 8 rows (was 5).

**Logs (Datadog-style):** a summary strip (requests loaded, error rate, p50/p95
latency, computed client-side from the loaded window); a clickable
status-distribution bar that replaces the plain chips (each 2xx/3xx/4xx/5xx
segment is sized by share and is the filter control); and expandable rows — click
a row for an inline detail drawer with the full request line, a latency bar marked
against the window p95, status meaning, client IP, and timestamp.

Both new Overview widgets are draggable/resizable and in the widget catalog. The
layout storage key was bumped (`analyticsLayoutV2` → `V3`) so the new default
arrangement shows up (one-time layout reset).

## 2026-07-25 — System tab widgets are now draggable/resizable, plus a new Load Average widget

Memory, Disk Usage by Mount, Disk I/O, and Network I/O now live in the same
`react-grid-layout` widget grid Overview/Content use — drag, resize, remove,
re-add, same as any other widget. The top-line stat cards and status strip
stay static, mirroring Overview's stat-card row.

Memory/Swap now render as a used/free split reusing the New vs Returning
bar+legend shape. Disk Usage by Mount is now a donut chart (with a list-view
toggle) showing each mount's share of total used space; `DonutChart`/
`Distribution` gained an optional `valueFormatter` so the legend can show
"28.8 GB" instead of a raw byte count.

## 2026-07-25 — Fix: disk mount values overflowing their row in the System tab

`.dd-top-val` is a fixed 44px column shared with narrower lists (top paths,
referrers); `"30.9 GB / 37.2 GB"` doesn't fit and wrapped across several
lines, blowing up row height and pushing the bar off to the side.

## 2026-07-25 — Fix: Docker file bind-mounts showing up as bogus disks in the System tab

`sysinfo::Disks` enumerated every mount in `/proc/mounts`, including Docker's
per-file bind mounts (`/etc/resolv.conf`, `/etc/hostname`, `/etc/hosts`), each
reporting the root filesystem's stats as if it were a separate disk. Filtering
to directory mount points in `system_metrics.rs` drops them.

## 2026-07-25 — Fix: crash when selecting the System tab in the admin Analytics dashboard

`currentTab` cast `tab` to `GridTab` without excluding `"system"`, so
`layouts["system"]` was `undefined` and the next `.some()` call threw before
any effect (and its API call) could run.

## 2026-07-25 — New: "System" tab on the admin Analytics dashboard (ADR-031)

Implements `docs/mockups/system-tab-mockup.html` — host-level CPU/memory/disk/
network, live-refreshing every 2s with a 2-minute sparkline history. No
`node_exporter`/Prometheus dependency (that stack is opt-in per ADR-023, and
this deployment doesn't run it): a `sysinfo`-backed background collector
(`backend/src/infra/system_metrics.rs`) refreshes in a `tokio::spawn`'d loop
and keeps an in-memory ring buffer, added to `AppState` the same way
`RequestLogWriter`/`NotificationHub` already are. New JWT-guarded
`GET /admin/analytics/system` endpoint; frontend `SystemTab` follows the
existing `LogsTab` precedent (a static, non-draggable subtab, not part of the
`react-grid-layout` widget-catalog system that Overview/Content use).

The mockup's "CPU BY MODE" stacked user/sys/iowait/idle chart isn't
implemented — the collector only tracks aggregate CPU%, not per-mode jiffies,
so a stacked breakdown would be fabricated rather than real. Shows a plain
CPU history bar instead, matching what's actually collected.

Verified: cargo fmt/clippy clean (dev + release), full backend test suite
passes; sass compiles clean, tsc/eslint/vitest (147 tests) all clean.

## 2026-07-25 — Fix: "top countries" analytics widget was permanently empty

`page_views.country` (migration `0007_analytics.sql:27`) existed as a column,
but `insert_page_view`'s actual `INSERT` never included it — no code path set
it, ever, regardless of traffic volume. Wired it through
(`AnalyticsRepository::insert_page_view`, `PgAnalyticsRepository`, the
`/analytics/collect` handler), reading Cloudflare's `CF-IPCountry` header
(added automatically to every proxied request — no separate geolocation
service/database needed, and `None` for `XX`/missing, e.g. hitting the origin
directly). "Top referrers" was already correctly wired — it just needs a real
browser executing the client-side JS beacon (`document.referrer`) to
populate, which a plain HTTP fetch can't trigger.

## 2026-07-25 — Fix: wiki chapter mobile navigation — no way to reach another chapter, or back to the book

Two real bugs, both in `WikiSidebar.tsx`/`.toc-col`:

1. `.toc-col { display: none; }` on mobile applied unconditionally, hiding
   the wiki book tree along with the per-doc TOC it shares the container
   with. The per-doc TOC is fine to drop (headings are still reachable by
   scrolling); the wiki tree isn't — it was the only way to jump to a
   non-adjacent chapter, and hiding it left mobile readers stuck with
   whatever the bottom prev/next links covered. Scoped the hide to
   `:not(:has(.wiki-tree))` and wrapped `WikiSidebar` in a native
   `<details open>` — desktop hides the `<summary>` toggle and keeps `open`
   always true (renders exactly as before), mobile gets a real tap-to-collapse
   chapter list with zero extra JS state.
2. The book title in the sidebar was plain text, not a link — there was no
   way back to the book's landing page short of the browser's back button.
   Now a real `<Link href="/wiki/[book]">`, kept outside `<summary>` since
   nesting an `<a>` inside a `<summary>` is invalid HTML and the two click
   targets would fight over the same click.

Also verified `wiki_prev`/`wiki_next` (`backend/src/app/document_detail.rs`)
is genuinely wired end-to-end to both the public and admin-preview `get_doc`
handlers, not dead code — if prev/next still don't show after redeploying,
that's a live-data issue (the pre-restructure orphaned single-page wiki
"books" have no siblings to link to), not a code bug.

## 2026-07-25 — Fix: mobile list-view columns overlapping (percentage math bug)

The earlier mobile fix for `.post-table--public` set one width per column class
regardless of how many `.col-meta` columns a table actually has —
articles/projects/series/wiki all have 3, but `SeriesPartsList` (sharing the
`--series` class) has only 1. `62% title + 3×19% meta = 119%` — well past
100%, and under `table-layout: fixed`, percentages summing past 100% don't
clip or wrap, they **overlap**. That's what was actually reported as
"columns overlap on mobile."

Fixed the math per real column count (60% + 3×13.3% ≈ 100% for the 3-meta
tables) and gave `SeriesPartsList` its own `post-table--series-parts` variant
(76% + 19% for its 1 meta column) instead of coincidentally inheriting
`--series`'s proportions, which only happened to look fine on desktop because
68% total left an unused gap rather than overflowing.

Also reverted admin content list's default back to `"grid"` (matching every
other section) per request — the earlier `"admin"` → `"list"` special-case
in `readViewMode` is gone.

## 2026-07-25 — Grid mode added to admin content list + wiki book index

Two pages only ever had a table/list view, with no `ViewToggle` at all —
`app/admin/page.tsx` (admin's own content table) and `WikiBookList.tsx` (the
public `/wiki` index). Added `AdminGridCard`/`WikiGridCard` (same `.feat-card`
shell every other grid view already uses) and wired in `ViewToggle` +
`readViewMode`/`writeViewMode` for two new `ViewModeSection` values, `"admin"`
and `"wiki"`. Grid mode intentionally has no checkbox/bulk-select on the admin
side — same scope boundary every other grid view here already has; bulk
actions stay a list-view-only feature. `"admin"` defaults to `"list"` (bulk
workflows are the common case there) while everything else defaults to
`"grid"`. Checked `admin/series`, `admin/wiki`, `admin/comments` — none use
the table pattern, so grid mode isn't a natural fit for them.

## 2026-07-25 — Mobile: Cmd+K footer overflow clipped the results count

`.cmdk-footer` (4 keyboard-shortcut hints + spacer + "N results") had no
`flex-wrap` and no mobile handling at all, overflowing the modal on a phone
and clipping the results count off the edge. Hid the hints on mobile — they
all name physical keys (↑↓, ↵, ?, tab) that don't exist on a touch device
anyway, so this is the honest fix, not just a space hack.

## 2026-07-25 — Mobile: list-view tables no longer force horizontal scroll; reading width grayed out where it's inert

- `.post-table` (articles/projects/series list view) has a `min-width: 640px`
  shared with the admin table — deliberate there, but forces a phone-width
  viewport into horizontal scroll on the public site. Since the default view
  just changed to grid, this had gone unnoticed until list view was tested
  directly on mobile. Added a mobile override (`min-width: 0`, widened title
  column, meta wraps instead of `nowrap`) — the compound selector had to match
  the desktop per-variant rules' specificity, or it would've silently lost
  regardless of source order.
- Reading width (narrow/standard/wide) is genuinely inert below ~720px — both
  non-standard options collapse to 100% width there (`_tokens.scss`'s
  `min(720px, 100%)`/`min(860px, 100%)` tokens). Grayed out + `pointer-events:
  none` on mobile rather than hidden, so the control isn't lost when the
  viewport widens again.
- Admin's own content table (`app/admin/page.tsx`, `.post-table` with no
  `--public` modifier) has 7 columns and none of the public table's
  `table-layout: fixed` treatment, so dropping `min-width` alone wouldn't have
  helped — combined natural column width still exceeds a phone viewport. Hides
  topic/kind/date columns on mobile via `nth-child` (checkbox, title, status,
  actions carry the actual workflow); `WikiBookList.tsx` already used the
  `--series` variant so it was covered by the public fix already, and the
  settings pages' `.ts-ov-table` was never affected (`width: 100%`, no
  `min-width`).

## 2026-07-25 — Recurring bug pattern: scroll escaping to the page, found in ~10 places

Root-caused via a screen recording: hovering the editor's `.render-diags`
warning list (in the split preview pane) and scrolling made the *whole page*
scroll, leaving blank space below the editor. `.render-diags` had no
`overflow` property at all — not a valid wheel-scroll target — and every
ancestor up to `.editor-fullbleed` is `overflow: hidden`, which clips
visually but also isn't a valid scroll target, so the browser's search for
one skipped all of them and landed on `document.body` (no overflow
constraint), scrolling the whole page. The earlier same-day fix
(`.preview-body` missing `min-height: 0`) was a real, legitimate issue but
not the actual trigger for this specific repro.

Audited every `overflow-y: auto`/`overflow: auto` region in `frontend/styles/`
and added `overscroll-behavior: contain` (the established fix already used
by `.sb-body`/`.tt-content`/`.file-list`) to every one still missing it:
`.render-diags`, `.insp-body`, `.modal.modal-wide .modal-body`,
`.media-grid`, `.cmdk-results`, `.article-solo`, `.about-sidebar`,
`.about-body`, `.filter-col .fc-body`, `.post-list`. Confirmed via an
existing code comment (`_content-lists.scss:311-314`) that public pages
(unlike the admin editor) have no height-bounded ancestor — the whole page
scrolls as one flow there, so chaining to the page is expected, not a bug;
those fixes are defensive hygiene, not confirmed-bug fixes. Also added
`overflow-anchor: none` on `html` (Chrome's scroll-anchoring heuristic is a
plausible contributor to the "only sometimes" flavor of this bug class).

Documented as a standing convention in `CLAUDE.md` (Coding conventions) so
future scrollable regions get this by default instead of the bug recurring a
third time.

## 2026-07-25 — Fix: editor page scrolled away (blank space below) after toggling stacked preview

Diagnosed from a screen recording: switching the editor's preview to `split-h`
(stacked) layout via the "stack" toolbar toggle could make the whole page
scroll down, leaving blank space below the editor shell. `.preview-body`
(`_admin.scss`) had `flex: 1; overflow-y: auto` but no explicit `min-height:
0` — a flex column item defaults to `min-height: auto`, refusing to shrink
below its own content's intrinsic height. Harmless in the default
side-by-side layout where there's slack to absorb it, but `split-h` gives
each pane far less vertical room, so the overflow blew past
`.editor-shell`'s bounds into a page-level scroll instead of staying
contained in the pane's own scrollbar. Added `min-height: 0`, matching the
same defensive pattern already used for `.editor-write-pane`/
`.editor-preview-pane` themselves in `split-h` mode.

## 2026-07-25 — Wiki restructured into 3 real multi-chapter books

Replaced the earlier 3 single-page wiki entries with 3 proper books — Rust
interview prep, web pentesting notes, and a distributed systems primer — each
with a root landing chapter (`slug === book`, per `app/wiki/[book]/page.tsx`'s
own comment) plus 4 ordered child chapters (`metadata.wiki.parent`/`order`),
15 documents total. Extracted the insert logic into a shared
`seed_wiki_chapters` helper so `seed_wiki` (standalone `--wiki`) and
`run_seed`'s Wiki section (`--content`/default) share one definition instead
of two duplicated, driftable copies. Also fixed a second content bug found
while writing this: a timeline directive's entries wrapped across multiple
lines, but the renderer treats one line as one entry — the continuation lines
were silently mangled into broken extra entries instead of erroring.

## 2026-07-25 — Fix: seeded wiki pages had no `wiki.book`, so they were published but invisible

The 3 wiki seed entries (added earlier today) got generic `{topic, tags}`
metadata but never the `metadata.wiki = {book, parent, order}` shape the
public `/wiki` route and `wiki_book_pages` query actually require (per
`domain::Document`'s doc comment and `infra/repo.rs`) — they were `status =
'published'` in the DB but effectively orphaned, assigned to no book, so
nothing on the site ever listed them. Fixed by giving each its own
single-page book (`parent: null` marks a book root). Also rewrote all three
into substantially more comprehensive articles using the site's directive
system (`:::matrix`, `:::callout`, `:::timeline`, `:::quote`, `:::details`,
highlighted code fences) instead of plain bullet lists, and added a
`wiki_seed_content_has_no_leaked_directive_fences` test — while rewriting,
one callout used `::::` (four colons) instead of the correct three, which
doesn't error, it just leaks the raw fence text into the rendered HTML; this
test guards against that exact mistake shipping unnoticed again.

## 2026-07-25 — Cmd+K AI chat input: bigger default size

The input `textarea` started at `rows={1}`, so its own two-line placeholder text
was visibly clipped before you'd typed anything. Bumped to `rows={2}` and gave
`.cmdk-ai-input` a bit more padding.

## 2026-07-25 — Mobile: tag filter chips + sort row now actually adapt

Both were designed as a single unbroken line and just got tighter as the viewport
shrank — the sort row (`.sort-row`/`.sort-opts`) had no `flex-wrap` at all, so its
options ran off the edge of the screen on a phone instead of wrapping. Added a
`max-width: 760px` block: sort row stacks its label above a wrapping button row,
tag chips get slightly bigger tap targets and gap.

## 2026-07-25 — Reading width: "wide" is now the default, "default" renamed to "standard"

`ReadingPrefs.proseWidth`'s three values were `"default" | "narrow" | "wide"`; renamed
the middle one to `"standard"` (clearer once it's no longer the automatic choice) and
changed the actual default to `"wide"`, across `lib/siteExtras.ts`,
`components/ReadingTools.tsx`, `app/admin/settings/page.tsx`, and the
`[data-prose-width="..."]` selectors in `_reader.scss`. Confirmed via the token values
(`--read-measure-narrow: min(720px, 100%)`, `--read-measure-wide: min(860px, 100%)`)
that narrow/wide are visually identical to each other on any mobile-width viewport
(both collapse to 100%), so this default change has no effect on mobile — it's only
observable on tablet-and-up viewports, where narrow/wide are genuinely distinct.

## 2026-07-25 — Cmd+K: pick a theme family, not just toggle light/dark

Added a `Theme: <family>` action per entry in `THEME_FAMILIES`, surfaced only
once the owner types (not in the palette's default view, to avoid swamping
the dozen base actions with 7 more). Picking one uses the same family-switch
precedence as the navbar's theme picker: preserves the current light/dark
mode, only changes which family renders it.

## 2026-07-25 — Codebase-wide bug sweep: 7 findings fixed, plus several more caught along the way

A full backend + frontend correctness/security sweep (independently verified before
fixing) turned up:

**Backend:**
- `api/feeds.rs` — the RSS feed's `?tag=` query param was spliced into `<title>`
  without `xml_escape`, unlike every other field in the same function — reflected
  XML injection via `GET /feed.xml?tag=`. Now escaped.
- `infra/ratelimit.rs` — `client_ip` trusted the *first* comma-separated entry in
  `X-Forwarded-For`; Caddy appends rather than replaces, so that entry is fully
  client-controlled, letting an attacker rotate it per request to dodge rate
  limits (e.g. login brute-forcing). Now reads the *last* entry — the one Caddy
  itself appended. Added a regression test.
- `api/auth.rs` — login skipped the Argon2 verify entirely for an unknown
  username (only ever called it for a known one), a timing side-channel for
  username enumeration. Now always runs a real Argon2 verify (against a fixed
  dummy hash when the username doesn't exist) so response timing doesn't leak
  which usernames are valid.
- `domain/ai_settings.rs` / `infra/ai/mod.rs` — the SSRF guard on an
  OpenAI-compatible `base_url` only checked the literal host string once, at
  settings-save time — a DNS-rebinding hostname (resolves safely at save time,
  to an internal address later) would bypass it. Added `validate_resolved_base_url`
  in the infra layer (DNS resolution is IO, so it can't live in the pure `domain`
  layer) that re-resolves and re-checks the actual IP on *every* request, closing
  the gap down to the brief window between resolve and connect instead of leaving
  a single save-time check as the only defense indefinitely.
- `api/content.rs` — reactions used an unauthenticated, client-supplied `reactor`
  string as identity with only a non-empty/max-length check. The frontend already
  generates a proper `crypto.randomUUID()`, so added a minimum-length check to stop
  a non-browser caller from picking a trivially guessable value.

**Frontend:**
- `components/EditorForm.tsx` — the autosave `setInterval` effect depended on
  `title`/`slug`/`summary`/`body`/`isDirty`, all of which change on every
  keystroke, so the interval was torn down and recreated on every character
  typed — the 8-second autosave never survived 8 uninterrupted seconds during
  continuous writing, silently never persisting a crash-recovery snapshot. Fixed
  with a ref snapshot so the interval depends only on `autosaveKey`.
- `components/navbar/NavbarThemePreview.tsx` — the swatch/accent-dot display
  state only synced on mount, not on route change, so navigating between pages
  with different per-page overrides left the navbar's own indicator stale. Fixed
  with a `MutationObserver` on `data-theme`/`style` (same pattern as
  `NavbarAppearance`), which also fixes staleness from *other* widgets changing
  the theme (see below).

## 2026-07-25 — More fixes found during the sweep: admin auth flash, theme mode/family symmetry, view-mode default, Cmd+K

- **`app/admin/layout.tsx` (new)** — every `/admin` page did its own client-side
  `useEffect`-based token check + redirect, so an unauthenticated visitor briefly
  saw a flash of admin content before the redirect fired. Added a layout-level
  guard that gates rendering until the token check resolves, fixing it once for
  every admin route instead of patching each page individually.
- **`components/navbar/NavbarAppearance.tsx` / `lib/theme.ts`** — the appearance
  toggle (and its day/night auto-recheck) set a *literal* `"light"`/`"dark"`
  (the default theme family), discarding whatever custom family (Nord, Gruvbox,
  ...) was active — switching mode silently reverted the family every time, not
  just at long-session day/night boundaries. Added `resolveVariantForMode`
  (resolves a mode against the *current* family) and used it in both places.
- **`components/navbar/NavbarThemePreview.tsx`** — `pickFamily` decided
  light/dark from this component's own local `activeTheme` state, which never
  learned about a mode change made by the separate `NavbarAppearance` toggle —
  so toggling to dark there, then picking a new family here, silently reverted
  to light. Fixed by reading the live applied theme (`isLightTheme()`, extracted
  to `lib/theme.ts`) instead of trusting local state that can go stale relative
  to a sibling component.
- **`components/CommandPalette.tsx`** — the "Toggle theme" command called
  `window.__setTheme?.()` directly, mutating the DOM without persisting to
  session storage, so the very next route change re-resolved the theme from
  the (unchanged) stored state and silently reverted it. It also had the same
  literal `"dark"`/`"light"` family-discarding bug as `NavbarAppearance` above.
  Fixed to use `setSessionTheme(resolveVariantForMode(...))`, the same
  persisted, family-aware path everything else uses.
- **`components/CommandPalette.tsx`** — pressing Tab with an empty query did
  nothing (guarded on `q.trim()`), so it fell through to the browser's native
  focus-next-element behavior instead of opening the AI chat panel. Removed the
  guard — `CommandPaletteAiChat` already falls back to its conversation list
  when `initialPrompt` is empty, which is the right landing spot for a bare Tab.
- **`lib/viewMode.ts` + all list/grid consumers** — changed the default view
  mode from "list" to "grid" for visitors with no stored preference (was an
  intentional design choice, not a bug — updated on request).

## 2026-07-25 — Fix: navbar theme-family switch always forced dark mode

`NavbarThemePreview.tsx`'s `readEffectiveTheme()` computed the picker's
`activeTheme` via `resolveAuto(site.theme)`, which passes a family key (e.g.
`"nord"`) through unchanged rather than resolving it against `site.mode` —
so it never actually returned a concrete light variant like `"nord-light"`.
`pickFamily`'s `isLightVariant(activeTheme)` check then always saw a
non-light value and took the dark branch, so switching theme family silently
discarded the visitor's current light/dark/auto preference. Fixed by reusing
`resolveThemeForPath` (the same precedence function the boot script and SSR
already use) instead of reimplementing resolution ad hoc.

## 2026-07-25 — `--wiki` seed flag

Added `seed_wiki()` (`backend/src/infra/seed.rs`) and a `--wiki` flag on the
seed CLI, upserting just the 3 wiki entries — same pattern as `--landing`, for
populating one section without the full `--content` demo set. Verified both
`cargo build`/`clippy` (dev and `--release`) clean before pushing, after the
release-build miss on the previous flag.

## 2026-07-25 — Fix: seed CLI failed to compile in release mode

`--analytics` referenced `infra::seed_analytics` unconditionally, but that
module is `#[cfg(debug_assertions)]`-gated (fabricated analytics data is
deliberately never compiled into release builds — see its doc comment). Split
the call into a `seed_analytics_if_available` helper with one impl per cfg: the
real seeding call in dev, a clear "dev-only, ignoring" stderr message in
release. `cargo build --release --bin seed` now succeeds; verified
fmt/clippy/build clean in both profiles before this was caught — should've been
checked in release mode from the start when the flag was added.

## 2026-07-25 — `--landing` seed flag (home + about only)

Added `seed_landing_page()` (`backend/src/infra/seed.rs`) and a `--landing` flag
on the seed CLI, upserting just the "home" and "about" pages — for populating
the landing experience without the demo posts/projects/wiki that `--content`
brings along.

## 2026-07-25 — Wiki seed content

Added three `Kind::Wiki` seed documents (`rust-ownership-cheatsheet`,
`cap-theorem-briefly`, `http-status-codes-that-matter`) to
`backend/src/infra/seed.rs` — the seed data previously only covered
Post/Project/Page, leaving the wiki section empty even with `just prod-seed`.

## 2026-07-25 — Configurable seed CLI, now shipped in the production image

`backend/src/bin/seed.rs` gained `--content`/`--analytics`/`--refresh` flags (no
flags = seed both, skipping what already exists) and is now built + copied into
the release Docker image (`backend/Dockerfile`), plus a `just prod-seed` recipe
running it against the live stack. Previously the binary was dev-only in
practice (not present in the runtime image, and the server's own auto-seed-on-
start is `#[cfg(debug_assertions)]`-gated, so release deploys start empty by
design). This gives an explicit, operator-triggered way to populate a fresh
production database with demo/placeholder content — real posts should still go
through the admin editor; seeded content is sample data, not meant to stay.

## 2026-07-25 — `just` recipes for the Docker Compose production deploy

Added `prod-up`, `prod-deploy`, `prod-logs`, `prod-down`, `prod-backup` to `justfile`,
wrapping the already-documented `docker-compose.prod.yml` + `Caddyfile` flow from
`docs/INDEX.md` — first real VPS deploy (Hetzner CX22, Falkenstein) driven by these
instead of ad-hoc commands. Removed an earlier bare-metal attempt (manual `cargo build
--release` + hand-rolled systemd units + a directly-installed Postgres) once we
realized it diverged from the documented Docker path and was re-fighting problems
(pgvector extension setup, OOM during LTO linking) the `pgvector/pgvector` prod image
and container memory limits already solve.

## 2026-07-20 — Site font settings, site-profile settings, and a backend-unreachable crash fix

**Font settings** — new `admin/settings/theme` "Fonts" section: separate UI-font and
coding-font catalogs (7 UI faces, 8 coding faces incl. self-hosted Nerd Font icon
subsets), a ligature on/off toggle (auto-disabled for fonts with no ligature glyphs),
and a "use coding font everywhere" override. Backend: `domain::FontSettings` (key
`site_fonts`), public `GET /api/fonts` + admin `PUT /api/admin/fonts`. Frontend catalog
lives in `lib/fonts.ts`; the theme boot script applies the choice before first paint.
Caching: added `CachedSiteSettingsRepository` (moka, wraps `SiteSettingsRepository`)
wired into `AppState` as `site_settings` — theme/fonts/profile settings all read
through it now instead of hitting Postgres per request.

**Site profile settings** — new `admin/settings/site` page: editable site brand
(replaces the hardcoded "genuine.dev" in the nav, hero typewriter animation, and page
metadata), logo/favicon upload (reuses the existing `StorageBackend`/`/api/admin/upload`
media pipeline), toggleable GitHub/LinkedIn/Twitter links (rendered on `/about` when
enabled), a comments on/off toggle (frontend hides the form/list; `create_comment` also
rejects server-side when off — the toggle is enforced, not just cosmetic), and an admin
password-change form. Backend: `domain::SiteProfile` (key `site_profile`), public
`GET /api/profile` + admin `PUT /api/admin/profile`; `PUT /api/admin/auth/password`
requires the current password, not just a valid JWT.

**Admin content list** — projects get a "featured" toggle in `row-actions` (patches
`metadata.featured` via the existing save endpoint) so the homepage's selected-projects
section doesn't require opening the full editor to add/remove a project.

**Fixed:** `lib/api.ts`'s `get`/`getDoc` threw uncaught on a network-level fetch failure
(backend unreachable/restarting) — thrown from a blocking top-level `await` in a
`force-dynamic` page, this happens too early for `error.tsx` to catch, so a backend
restart flashed Next's raw unstyled crash page instead of the site's own error/not-found
UI. Listing fetchers now return `[]` and `getDoc` returns `null` on a network failure
(same "degrade, don't crash" call already made for theme/font/profile settings), so a
backend blip renders an empty list or the site's own not-found page instead of crashing.

**Fixed:** `/series` (the index) was missing from `AppChrome`'s panel-page list, so it
got the default padded shell + footer/Subscribe even though it uses the same
`.projects-shell` layout as `/projects` (which correctly has no footer) — added it
alongside `/projects`.

**Removed:** the admin content list's sidebar filter layout and its settings toggle —
top-row was the only layout actually in use; the sidebar variant, its `AdminFilterPanel`
code path, `RailToggle` (now unreferenced), and the `adminPrefs`/`filterLayout`
localStorage key are all deleted rather than left as dead code.

**Also:** redesigned `/offline` (was a single 72px word stretched to the same size as a
404/500 3-digit code — an icon glyph + styled link cards + a "retry connection" button
match `not-found.tsx`'s visual language instead); topic-color swatches on
`admin/settings/topics` now render as a flush circle (was the browser's native
`<input type=color>` chrome, which reads as an inconsistent little chip next to the
site's other circular swatches).

---

## 2026-07-20 — DEPLOY.md gets a domain-registration step; go-live planning starts

`docs/DEPLOY.md` assumed a domain already existed (started at "point DNS at the box").
Added it as a real numbered step 1 (Cloudflare Registrar / Porkbun / Namecheap), and
renumbered the rest — provision → DNS → harden/Docker → deploy files → `.env` → uploads
dir → build → smoke test → backups → updating — into one continuous sequence meant to
be run by hand with each step verified before the next, not a script to fire and walk
away from. Also noted explicitly that leaving `SMTP_*` blank at launch is a legitimate
choice (subscribe/confirm/unsubscribe all still work against `LogMailer`), not a
placeholder — swapping in a real provider later is an env-var change, no code/migration.

Decisions for this go-live pass: Hetzner CX22 (matches the runbook's existing target),
commands run by the owner directly with step-by-step guidance rather than handing over
SSH access, real SMTP deferred past initial launch.

## 2026-07-20 — Real terminal output as a fence type (`​```ansi`/`​```terminal`)

New fence language for pasting real captured terminal output (`cargo build
--color=always 2>&1`, `cargo test`, `clippy`, …) — real ANSI SGR escape codes
converted to actual color/weight/underline, not paraphrased or screenshotted.
Uses the `ansi-to-html` crate (real parser: 3/4/8-bit + truecolor, bold/
italic/underline/overline/strikethrough/faint — not a heuristic that guesses
at "error:"/"warning:" text conventions, which was considered and rejected).
Colors resolve through the site's own theme tokens: the crate's default
output is `color:var(--red,#a00)` etc., and `--red`/`--green`/`--blue`
already match this site's semantic tokens with no alias needed; `--yellow`/
`--magenta`/`--cyan`/`--black`/`--white`/bright-* are aliased onto
`--warn`/`--purple`/`--acc`/`--bg`/`--text` in `_tokens.scss` so pasted
output follows the reader's active theme instead of a fixed ANSI palette.
Reuses `render_code_block`'s exact chrome (filename header, copy button,
line gutter, `highlight`/`wrap`/`linenos` fence attrs) — only the tokenizer
differs. Copy button copies plain text (`strip-ansi-escapes`), not raw
escape bytes. Malformed/unsupported escape sequences degrade to plain
escaped text per-line rather than failing the block. Processes SGR state
per-line, not across the whole block — a deliberate, documented scope limit
(see the doc comment on `render_ansi_block`). `ansi` added to the editor's
language dropdown (`CodeBlockMeta.ts`); lowlight has no real grammar for it
so the in-editor preview falls back to its own guess while typing — cosmetic
only, the real conversion is server-side on render.

Added a seed post (`real-terminal-output-not-paraphrased`) demonstrating it
with a real rustc `E0502` borrow-checker error and a `cargo test` run —
verified end-to-end against the dev database, not just unit tests.

## 2026-07-19 — Publish notifications no longer block the save response

`api::admin::save` used to `.await` `notify_new_post` inline, which sends to
every confirmed subscriber sequentially (one SMTP round trip at a time) —
publishing to a mailing list of any real size meant the admin's save button
hung for however long that took, or hung entirely on a slow/unreachable mail
server. Now fire-and-forget via `spawn_publish_notification`, matching the
same-file precedent `spawn_reembed` already set for exactly this reason.
Found via a targeted perf pass (N+1s, hot-path clones, render pipeline
allocations) — the other candidates checked out clean or weren't worth
fixing at this traffic scale (see conversation, not written up as an ADR).

## 2026-07-19 — Closed two of ADR-029's deferred items (ADR-030)

`analytics::title_map` no longer runs raw SQL against `documents` — it composes
`SharedContentRepo::list_published_posts`/`list_published_by_kind("project")`,
the same data the injected, cached repo already serves. `api/admin.rs`'s
`reorder_series`/`reorder_book` validation logic extracted into
`app::content_ordering::{ReorderSeries, ReorderBook}` behind a new
`ContentOrderingRepository` port (`PgContentOrderingRepository` delegates to
the existing, unchanged SQL) — same pattern as `SaveDocument`/`DuplicateDocument`,
with 7 new unit tests against a fake.

Explicitly **not** done, after actually scoping it: wiring every remaining
repo through `AppState` instead of per-handler construction. It would touch
~30 call sites for no real gain — these ports aren't trait objects (`async fn`
in trait isn't object-safe without boxing), so moving `Repo::new(pool.clone())`
into `AppState` doesn't add testability, only code motion. `SharedContentRepo`
lives in `AppState` because it wraps a cache, not because DI-through-state is
inherently better. See ADR-030 for the full reasoning.

## 2026-07-19 — Backend audit fixes (ADR-029)

Ran a 4-track self-audit (architecture/layering, security, code quality/idioms/DRY,
test coverage) after ADR-028 closed the roadmap's known gap, then fixed everything
flagged as worth doing in one pass:

- **Security**: `/api/auth/login` now rate-limited (5/min per IP, matching every
  other public write endpoint) — it was the sole exception guarding the single
  admin credential. JWT expiry cut from 7 days to 1, bounding the blast radius of
  a compromised token given there's no logout/revocation path by design.
- **Architecture**: `api::content`'s `assemble_detail`/`wiki_neighbors` extracted
  into `app::document_detail::AssembleDocumentDetail`, behind a new
  `DocumentAdjacencyRepository` port (`PgDocumentAdjacencyRepository` delegates to
  the existing, unchanged SQL) — same shape ADR-028 already fixed for save/duplicate.
- **Silent failures**: `infra::subscribers::notify_new_post` and the analytics
  beacon's page-view insert now log on failure instead of discarding the error
  (`let _ = ...`).
- **Dedup**: the "parse a slug, 404 if unparsable" pattern (5 call sites) collapsed
  into `api::parse_slug_or_404`. Dead `range` parameter removed from
  `api::analytics::finish_window`.
- **Performance**: `api::analytics::dashboard()`'s ~13 independent window queries
  now run via `tokio::try_join!` instead of one at a time.
- **Tests** (+19): `SaveDocument`/`DuplicateDocument` unit tests against fakes;
  `PgReactionRepository::toggle` and `PgCommentRepository::list_all_with_post`
  integration tests (extending `repo_integration.rs`'s existing testcontainers
  harness); `RateLimiter`'s sliding-window eviction logic (boundary, per-key
  isolation, the 50k-key clear valve, poisoned-lock recovery); `api::auth`'s
  `decode_jwt` rejecting expired/tampered/garbage tokens — the actual property
  `AuthUser` depends on, previously only round-trip-tested on the happy path.

Deliberately deferred (see ADR-029 for the reasoning): `AppState`'s ad-hoc
per-handler repo construction, `api/analytics.rs`'s one raw-SQL query bypassing
a port, and further narrowing `AppError`'s `sqlx`-typed surface in `app::ports`.

## 2026-07-19 — Hexagonal refactor known gap closed (ADR-028) + `globals.scss` split

Closed all five follow-up items ROADMAP §13 tracked from the 2026-07-12 audit:
`SaveDocument`/`DuplicateDocument` use cases extracted out of `api/admin.rs`
into `app/document_use_cases.rs` (ports as constructor args, handlers now a
thin HTTP translation); `domain::DomainError` (no `sqlx` dependency) with a
`From<DomainError> for AppError` conversion at the `app`/`infra` boundary,
so domain code no longer transitively depends on `sqlx` through the shared
error enum; `ContentRepository::{get_by_slug, get_published_by_slug, delete}`
now take `&Slug` instead of a bare `&str`, with callers parsing at the HTTP
boundary (an unparsable slug resolves to the same 404/no-op the old bare-`&str`
version gave, not a new validation error); `backend/tests/repo_integration.rs`
— `testcontainers`-backed integration tests against a real `pgvector/pgvector`
container running actual migrations, covering filters/pagination/FTS that were
previously only unit-tested via fakes; `BIND_ADDR`/`JWT_SECRET`/
`ADMIN_USERNAME`/`ADMIN_PASSWORD` consolidated into `Config`/
`config::jwt_secret()` (`server.rs` and `api/auth.rs` no longer independently
re-read `JWT_SECRET` with their own copy of the dev fallback literal). See ADR-028.

Also split `frontend/styles/globals.scss` (5,051 lines, no internal structure)
into 16 `@use` partials along the file's own existing section markers —
`_tokens`/`_base` hold the shared `$themes`/`$topics` map and mixins
(`liquid-glass`, `ui-scrollbar*`, `read-column-host`), one partial per feature
area otherwise. Assembled back via `@use "..." as *;` in the original source
order so the cascade is unchanged; verified equivalence by diffing `sass`-compiled
CSS before/after (byte-identical) rather than relying on review alone.

## 2026-07-18 — Retrieval search moved onto `rig-postgres` (ADR-027)

`infra::ai::embeddings::search_similar` now runs through
`rig-postgres::PostgresVectorStore::top_n` instead of a hand-written `<=>`
cosine query — see ADR-027 for why the phase-4 RAG work shipped with the
hand-rolled version despite ADR-026 naming `rig-postgres` as the target.
`document_embeddings` gained a `document jsonb` column (`{chunk_text, title,
slug}`) since `top_n` reads a fixed `(id, document, embedding)` shape with no
join back to `documents`; `pipeline::reembed_document`/`reembed_all` now take
`title`/`slug` to populate it. The embedding *write* path (chunking, batching,
the atomic per-document delete-then-insert) is unchanged — only the search
side moved. No new migration file — the app isn't live yet, so migration
`0013` was edited in place rather than adding an `ALTER TABLE`.

## 2026-07-18 — RAG on rig-core: real retrieval + embedding settings UI (Phase 5) [`feature/rag-rig`]

Admin-only `GET`/`PUT /admin/ai/embedding-settings` (masked-key, same pattern
as chat settings) plus the settings-page UI section (provider/model/key,
"Reindex all content" button). `embedding_settings` domain type stored under
`site_settings` key `embedding_settings`. Completes the RAG phase plan —
see ADR-026.

## 2026-07-18 — RAG on rig-core: retrieval replaces flat site-context (Phase 4) [`feature/rag-rig`]

`build_site_context()`'s flat titles/summaries/tags dump is gone —
`retrieve_context()` embeds the live query (chat message, or
instruction+snippet for whole-document suggest) and pulls the top-6 most
similar stored chunks via `embeddings_repo::search_similar`
(`document_embeddings.embedding <=> query_embedding`, filtered to the
currently-configured model). Retrieval failure always degrades to a
placeholder string, never a broken request.

## 2026-07-18 — RAG on rig-core: embedding pipeline (Phase 3) [`feature/rag-rig`]

`EmbeddingProvider` port + `RigEmbeddingProvider` (Voyage/OpenAI via
`rig-core`, both forced to a 1024-dim output). Heading-first markdown
chunker (`infra/ai/chunking.rs`). `document_embeddings` persistence
(transactional delete-then-insert per document). `admin::save` fires a
background re-embed after every upsert; `POST /admin/ai/reindex` backfills
existing content. See ADR-026.

## 2026-07-18 — RAG on rig-core: rig-core replaces hand-written AI clients (Phase 2) [`feature/rag-rig`]

`backend/src/infra/ai/{anthropic,openai}.rs`'s hand-written HTTP clients
replaced by `rig-core`-backed implementations of the same `AiProvider` port
— zero call-site changes (chat, suggest, `DIRECTIVE_REFERENCE`, `SuggestMode`
token budgets all untouched). See ADR-026.

## 2026-07-18 — RAG on rig-core: pgvector infra + embeddings schema (Phase 1) [`feature/rag-rig`]

Both `docker-compose*.yml` Postgres images swapped to `pgvector/pgvector:pg17`.
Migration `0013`: `vector` extension + `document_embeddings` table
(`vector(1024)`, HNSW cosine index) — dimension fixed at 1024, not the more
common 1536, since Voyage AI's models only accept a discrete
`output_dimension` of {256, 512, 1024, 2048}. Foundation for ADR-026's RAG
plan — no app code wired up yet.

## 2026-07-17 — AI integration, Phase 4 (in progress): persistent Cmd+K chat backend [`feat/ai-integration`]

New `ai_conversations`/`ai_messages` tables (migration `0012`) and admin-only
CRUD in `api/ai.rs`: `GET`/`POST /admin/ai/conversations`,
`GET`/`DELETE /admin/ai/conversations/{id}`, `POST .../{id}/messages`. Each
turn runs against the full stored history plus a site-content-awareness
system prompt (`build_site_context` — a flat titles/summaries/tags/topics
listing via the existing `ContentRepository::list_all`, capped at 300 docs;
not RAG, not needed at this site's scale). Frontend (palette wiring, chat
panel, conversation list UI) not yet built. See ADR-025.

## 2026-07-17 — Fix: AI provider rate limits showed the wrong error [`feat/ai-integration`]

A 429 from the provider was falling into the same generic "AI request
failed — check your API key" message as every other failure. Added a
distinct `AppError::AiRateLimited`/`ApiError::AiRateLimited` (passed through
as a real 429, not the generic 502) and had `lib/admin/client.ts`'s `authed`
carry the HTTP status on its thrown error (`ApiRequestError`) so the
BubbleMenu's `aiErrorMessage` can show "wait and retry" instead of "check
your key" when that's what actually happened.

## 2026-07-17 — Fix: unhandled fetch rejection, analytics trend wrap, `auto-fill` grid gaps [`master`]

`lib/analytics.ts`'s `sendPageView` wrapped `fetch` in a `try/catch`, which
only catches a synchronous throw — not the promise's async rejection on a
network failure, so a failed beacon surfaced as an unhandled rejection in
the browser console. Fixed with `.catch(() => {})` on the fetch promise
itself. Also: the analytics dashboard's trend column was a fixed `42px`
(sized for the "trend" header label, not for content like `▲ 15300%`), so
large percentages wrapped onto their own line — widened + `nowrap`. And five
`grid-template-columns: repeat(auto-fill, ...)` grids (theme cards,
settings-section cards, `/series` landing, portfolio services, media
library) were reserving space for empty tracks instead of letting existing
items stretch to fill the row (the classic `auto-fill`-vs-`auto-fit`
pitfall) — switched to `auto-fit` to match the convention already used
elsewhere in the stylesheet.

## 2026-07-17 — AI integration, Phase 3: editor BubbleMenu AI actions [`feat/ai-integration`]

The first user-triggerable AI feature. Select text in the editor → the
BubbleMenu's **✦ AI** button (quick actions: Rewrite/Expand/Shorten/Fix
tone, or a free-text instruction) → `POST /admin/ai/suggest` (single-shot,
no chat history) → review the suggestion → Accept (replaces the selection)
or Discard (doc untouched) — no auto-apply anywhere. The button stays
disabled with an explanatory tooltip when no provider key is configured
(checked once per editor mount via `adminGetAiSettings`), rather than only
surfacing the failure after a click.

## 2026-07-17 — AI integration, Phase 2: `AiProvider` port + admin AI settings panel [`feat/ai-integration`]

Foundation for every later AI feature, no user-visible AI action yet:
`AiProvider` trait (`app/ports.rs`) plus hand-written `AnthropicProvider`/
`OpenAiProvider` clients (`infra/ai/`), `ai_settings` stored via
`site_settings`, and an admin-only `/admin/settings/ai` panel. The API key
is masked on every read and only overwritten on `PUT` when a real new value
is submitted. See ADR-025.

## 2026-07-17 — AI integration, Phase 1: local grammar/spell checker [`feat/ai-integration`]

`harper-core`-backed grammar/spell checking, always on, free, local — no
`AiProvider` involved. `POST /admin/grammar-check` (admin-only); prose gets
wavy-underline `Decoration`s with a click-to-fix popover
(`components/editor/GrammarCheck.ts`); directive-body issues (no
ProseMirror position to decorate — the text lives in node attrs, not child
text) surface in the editor's diag sidebar under a new "Grammar & spelling"
group with working jump-to-block. One combined `/admin/grammar-check` call
per debounced edit covers both prose and every directive's extracted text,
built from a single document walk (`lib/editor/grammarMap.ts`) so the
checked text and its position map can't drift apart.

## 2026-07-17 — Nested wiki/book chapters (`Kind::Wiki`) [`feat/wiki-books`]

ADR-024: GitBook-style docs for security-research notes — a book of nested
chapters with a persistent tree sidebar and whole-book prev/next, distinct
from the existing flat/single-level series feature.

- **Backend**: new `Kind::Wiki`; tree placement lives in
  `metadata.wiki = {book, parent, order}` (mirrors series' `{name, part}`
  one level deeper — `parent` is another chapter's slug, arbitrary nesting
  depth needs zero future migration). `repo::set_book_order` (one atomic
  `jsonb_to_recordset` update) and `repo::list_book_flat` (one flat query);
  `domain::wiki::{build_tree, dfs_flatten}` walks the tree in Rust — no
  recursive SQL. `POST /admin/wiki/reorder`, `GET /wiki`, `GET /wiki/{slug}`;
  `wiki_prev`/`wiki_next` (whole-book DFS order) on `PostDetail`. Migration
  `0011` adds a supporting expression index only, no new table.
- **Frontend**: `/wiki/[book]` (book landing = the root chapter's own body)
  and `/wiki/[book]/[slug]` (chapter view) — both resolve by the document's
  own globally-unique `slug`, no ancestor-path validation (scope cut: a
  mismatched URL is cosmetically odd, never wrong content). `DocArticle`
  gained a `wikiBook` prop swapping the per-doc h2/h3 TOC for a
  `WikiSidebar` tree when `doc.kind === "wiki"`, and prev/next reroutes to
  `wiki_prev`/`wiki_next` within the book.
- **Admin**: `/admin/wiki` — a tree editor with ▲▼ (reorder) and ⇤⇥
  (indent/outdent) buttons, not drag-and-drop (same call `ListEditor` made
  for `:::diagram-sequence` steps — a tree move is order *and* depth at
  once). Depth capped at 2 admin-editable levels (`MAX_DEPTH = 1`); the data
  model itself has no such limit. `EditorMetaTab` gained a book/parent
  picker for initial placement on save (refined via drag-free reorder
  after).
- **Scope cuts**: no canonical-path redirect, no drag-to-nest, no
  search-within-book (existing FTS already covers wiki chapters), no
  versioning beyond the existing `document_revisions` snapshot-per-save.

## 2026-07-12 — Observability: structured logs, request correlation, Prometheus, OpenTelemetry [`master`]

Phase 7 (ROADMAP), ADR-023: `tracing` already existed but nothing exported or
correlated it. Landed as five independently verified commits:

- **JSON logs in release**, ANSI pretty-print kept in dev (`telemetry::init`).
- **Per-request correlation id** (`x-request-id`, generated or passed through
  from an upstream proxy) attached to the tracing span and echoed on the
  response.
- **`/metrics`** (axum-prometheus): request count, latency histogram, in-flight
  gauge, labeled by method/endpoint/status. Scoped out of the existing
  visitor-analytics capture middleware and out of Caddy's public routes —
  reachable only inside the docker network.
- **OpenTelemetry trace export** over OTLP/gRPC (async `tonic` transport, not
  the blocking-reqwest default), gated entirely on `OTEL_EXPORTER_OTLP_ENDPOINT`
  — unset, zero behavior change. Verified against a real Jaeger instance:
  spans arrive end-to-end.
- **`login`/`save`/`render`** instrumented as the first use-case-level spans
  (`#[tracing::instrument]`), verified nesting correctly under the request span
  with their fields attached (`username`, `slug`/`kind`/`status`,
  `markdown_len`).

Deliberately kept separate from the Postgres-backed visitor analytics
(`request_logs`/`page_views` → `AnalyticsDashboard.tsx`) — different retention
model (durable BI vs. ephemeral debug traces) and different privacy posture.
`docker-compose.observability.yml` adds Prometheus/Grafana/an OTel collector as
opt-in infra alongside the main stack.

## 2026-07-12 — Codebase audit: security, error-handling, dependency/CI hygiene [`master`]

A cross-cutting pass (backend Rust, frontend Next.js, repo meta) prompted by a
request to check for issues/inconsistencies/design-pattern violations across the
codebase, deferring the deeper hexagonal-refactor work to ROADMAP §13's "Known
gap" section rather than attempting it piecemeal. Ten verified, individually
committed groups:

- **Security:** release builds now refuse to start without `JWT_SECRET` (dev
  keeps an insecure fallback under `#[cfg(debug_assertions)]`); CORS is
  origin-scoped to `SITE_URL` in release (was unconditionally permissive);
  `/uploads` gets `Content-Security-Policy: sandbox` + `X-Content-Type-Options:
  nosniff` response headers, mitigating stored-XSS via uploaded SVGs.
- **Error handling:** replaced ~8 silent `unwrap_or_default()`/`.unwrap()`
  swallows with logged fallbacks (`api/theme.rs`, `infra/subscribers.rs`,
  `api/feeds.rs`, `infra/repo.rs`), and recovered a poisoned-mutex panic in
  `infra/ratelimit.rs` instead of propagating it.
- **Backend cleanups:** deduped a hex-color validator that existed identically
  in `domain/theme.rs` and `domain/topic.rs` into `domain/color.rs`; split a
  redundant `valid_accent`/`self.accent == PER_TOPIC` check into two correctly
  scoped predicates (`valid_accent` vs `valid_site_accent`).
- **Topic colors unified on fixed hex** (see ADR-021) — three curated topics
  previously fell back to `var(--acc)`/`var(--blue)`/`var(--purple)` and so
  rendered inconsistently across pages; now every topic (including the admin
  settings page's picker) reads the same literal hex from one canonical set.
- **Frontend lint:** fixed unescaped JSX entities, a React Compiler
  memoization error in `NavbarTray` (dropped the `useMemo` — the filtering is
  cheap enough not to need it), and a false-positive `beforeInteractive`
  lint warning on the theme boot script (App Router hoists it into `<head>`
  automatically; the rule only knows about the Pages Router).
- **Frontend dedup:** `lib/siteTheme.ts`'s admin saves now route through the
  existing `authed()` helper instead of hand-rolled Bearer fetches; added a
  shared `publicGet<T>` for the three identical public-read-with-fallback
  functions and a `topicColorMap()` converter (previously `Object.fromEntries`
  repeated at three call sites); the navbar settings page now imports
  `DEFAULT_ORDER` from `lib/navbar.ts` instead of keeping its own copy; navbar
  presets set `showInAdmin` explicitly instead of silently inheriting a
  default that had drifted from each preset's actual widget set (ADR-019);
  added vitest tests that execute the generated theme boot script in a
  sandboxed DOM stub and assert it agrees with `resolveTheme()` across the
  site-default/page-override/session-override/per-topic matrix.
- **Packages/runtime:** Node 22 → 24 LTS in Docker and CI (local dev
  unaffected); `@types/node` to match; attempted eslint 9 → 10 (peer range
  allows it) but reverted — `eslint-config-next`'s bundled `eslint-plugin-react`
  throws under eslint 10 today; `tsconfig` target ES2017 → ES2022;
  `cargo update` + `npm update` within existing ranges.
- **CI/CD:** `deploy.yml` watched `branches: [main]` but the repo's default
  branch is `master`, so the image-publish workflow had never actually
  fired; fixed, and the frontend CI job now runs `npm run lint`/`npm test`
  (previously build-only). Bumped `actions/checkout`, `actions/setup-node`,
  `docker/login-action`, and `docker/build-push-action` to current majors,
  clearing the deprecated Node 20 Actions-runner warning.
- **Repo meta:** added `LICENSE` (MIT) and `.github/dependabot.yml` (weekly
  cargo/npm/github-actions update PRs) — neither existed before.
- **Docs:** this entry, a new root `README.md`, ADR rows 018–022, ER-diagram
  additions for `notifications`/`reactions`/`media`/`site_settings`, and
  ROADMAP status flips for the DB-backed-theme and media-library rows that
  had shipped without the roadmap being updated.

Deliberately **not** done in this pass (tracked in ROADMAP §13): the full
hexagonal app-layer extraction, per-layer error types, `Slug` on read paths,
`testcontainers` repo tests, splitting `globals.scss` into partials, and a
trusted-proxy IP allowlist for the rate limiter.

## 2026-07-12 — Per-topic admin colors, navbar tray polish, theme-adaptive code highlighting [`master`]

- **Admin topic colors:** owners can now override a curated topic's accent or
  add a brand-new topic entirely from Settings, backed by `site_settings`'s
  `topic_colors` key (`GET /api/topic-colors`, `PUT /api/admin/topic-colors`).
  `domain/topic.rs` validates keys (`^[a-z][a-z0-9-]{0,39}$`) and hex values.
- **Theme families gained a `mode`** (light/dark/auto) and **`family_overrides`**
  — a per-family snapshot of page overrides, so switching the site's theme
  family back and forth restores each family's own customisation instead of
  clobbering it.
- **Navbar widget tray:** widgets gained a `showInAdmin` flag independent of
  the public-site enabled/collapsed state (see ADR-019), and the collapsed
  rail's cell filtering was fixed to respect it.
- **Syntect code highlighting now emits classed spans** instead of baking one
  fixed syntect `Theme`'s literal RGB into inline `style=` attributes — code
  blocks now follow the visitor's active theme/light-dark mode like the rest
  of the page (see ADR-020).
- Assorted section-color-to-theme-var conversions and a hairline/border design
  pass across list and card surfaces, plus a glass-material nav treatment.

## 2026-07-11 — Redesign theme settings into a two-pane editor [`master`]

The settings page was one long narrow column — presets, builder, accent, and
preview all stacked, so the live preview scrolled out of view exactly when
picking colors, and the available width went unused. Now: controls (presets +
builder) on the left, a sticky live preview with the accent picker beneath it
on the right — collapsing to a single column below the admin content
breakpoint. The preview itself got richer (a surface card, a code line,
primary/ghost buttons) so contrast and the accent on interactive elements are
all visible together, not just an isolated swatch.

## 2026-07-11 — Theme builder: define custom palettes in the database [`master`]

An owner can now create a theme from four colours (background, surface, text, accent) in
Theme settings; it's stored in the DB and works everywhere a built-in does — no code
change, no rebuild. This collapses the five-places-in-lockstep cost of adding a theme.

- `lib/customTheme.ts` derives the full ~20-variable palette from the four inputs
  (`color-mix` for structural tokens; the semantic family inherited from the built-in
  dark or light palette by background luminance) and emits a `[data-theme="slug"]` rule.
  Pure and tested (9 cases).
- Custom themes live in `site_settings.custom_themes`; `GET /api/custom-themes` (public,
  needed to render) and `PUT /api/admin/custom-themes`. `CustomTheme` is validated on the
  backend (hex colours, slug shape, no built-in shadow, no duplicates) because the four
  colours are interpolated into a `<style>`.
- The root layout injects that `<style>` in `<head>`, so a custom theme applies before
  first paint — identical to a built-in. `SiteTheme` validation now also accepts a stored
  custom slug, so a custom theme can be the site default or a page override.
- Settings: a builder (four colour pickers + live preview) and a card per custom theme,
  selected and deleted inline.

Verified in a production build: creating "Ocean" stores it, it appears as a 14th card,
and setting it site-wide paints the live homepage `#0a1929`/`#2ec4b6` with derived
tokens and `color-scheme: dark`; the backend rejects an undeclared slug (400).

## 2026-07-10 — Light variants of the four new themes [`master`]

Nord, Gruvbox, Dracula and Rosé Pine gained their official light palettes (Snow Storm,
Gruvbox light, Alucard, Dawn) — nine themes → thirteen. Wired through the same five
places: `$themes`, the `color-scheme: light` list, backend `THEME_KEYS`, `THEME_PRESETS`
/`THEME_LABELS`, and the settings swatches. Verified in-browser: each renders a light
background with its own accent and applies `color-scheme: light`, and the backend
accepts every new key while rejecting a bogus one.

## 2026-07-10 — Four more themes + per-theme accent [`master`]

- **Added Nord, Gruvbox, Dracula and Rosé Pine** (five themes → nine), wired through every
  place a theme lives: the CSS `$themes` map, `color-scheme`, backend `THEME_KEYS`
  validation, `THEME_PRESETS`/`THEME_LABELS`, and the settings-panel swatches. The navbar
  picker maps `THEME_PRESETS`, so it lists them automatically.
- **Picking a theme adopts its signature accent.** Matrix and Midnight looked identical in
  the live preview because the accent-driven parts (eyebrow, pills, highlight) kept the
  previously-set accent regardless of theme. Now each theme reads as itself; the accent is
  still freely customisable afterward. Verified in-browser: all nine render with distinct
  background *and* accent, and setting `nord` site-wide paints the live homepage nord.

## 2026-07-10 — Theming precedence + settings-preview contrast [`master`]

- **A visitor's navbar theme pick now wins over a per-page override.** The precedence was
  `page override → session`, so the navbar picker did nothing on pages that had an
  override (projects, posts). It's `session → page override → site default → system` now,
  for both theme and accent. `applyPostTopic` also yields to a session accent.
- **The precedence lived in two copies** — the pre-paint boot script and
  `resolveThemeForPath` — which could drift and flash the theme on hydration. Extracted
  the shared logic into a pure `resolveTheme`, tested across all seven precedence cases;
  the boot script mirrors it exactly.
- **Theme-settings live preview** derived light-vs-dark text from `bg === "#f6f7f9"`, so
  every non-`light` theme got dark text — sepia rendered dark text on its light
  background. Each theme now carries explicit `text`/`muted` colours. Verified in-browser
  across all five themes.

## 2026-07-10 — Portfolio case studies are CMS documents [`master`]

All three case studies (`notiq`, `db-labs`, `genuine-dev`) are now editable drafts, and
the hand-built `app/projects/<slug>/page.tsx` files are gone. Publishing a project makes
it live; that is now the *only* thing that does.

- `[slug]` no longer redirects to a static page (`PORTFOLIO_ROUTES` deleted) and renders
  projects with `meta={false}` — it never did, so a CMS project got the post layout with
  a TOC rail.
- `DocArticle` puts a doc whose body contains `:::hero` in the wide `.portfolio-page`
  shell and suppresses its own `<h1>`, since the hero carries the title.
- **Removed the WIP slug list.** Project visibility was gated *both* by publication status
  and by a hardcoded `WIP_PROJECT_SLUGS` set — publishing a case study would have left it
  hidden in production. Status is the single source of truth.
- **`\:::` escapes a fence.** A concept description on the genuine.dev page literally
  begins ":::mermaid and :::math emit placeholder nodes", which opened a directive and
  swallowed the rest of the document. Prose that starts like a fence can now say so.
- `:::rainbow` accepts custom colours; `:::footer-links` renders the case-study footer.

Each conversion was verified against its live page before the page was deleted: identical
counts for every content class, and identical SVG node counts (notiq 168 `<text>`,
db-labs 38, genuine-dev 61). All three are `status=draft`, so nothing is public yet.

## 2026-07-10 — Portfolio blocks as directives; NotiQ editable [`master`]

Audited every hand-built portfolio block against its directive. Five already matched
(`cards`, `grid`, `stack`, `concept`, `accordion`); four had no faithful equivalent, so
converting a page would have silently changed it. Added them rather than approximating:

- `:::hero "eyebrow" "Title"` + lead + `label | value` pills after `---`, emitting the
  exact `PortfolioHero` markup. `[[run]]` in the title paints it in the accent colour.
- `:::rainbow` — the five-band `.divider5.portfolio-rainbow` divider.
- `:::signal-list` + `:::sig tag class` — the tagged signal list (distinct from
  `:::signals`, which is the decision grid).
- `:::comm-table` — `.table-scroll-wide > .comm-table`, with the protocol cell tagged.
  A row with the wrong number of `|` fields is reported, not silently column-shifted.
- `:::accordion … open` renders a phase expanded, as the portfolio pages do for the first.

**NotiQ is now an editable draft** (`kind=project`, `status=draft`), converted from
`app/projects/notiq/page.tsx`. Verified structurally against the live page: identical
counts for every content class (8 `svc-card`, 27 `svc-tag`, 5 `phase`, 20 `decision`,
14 `cov-item`, 25 `stack-item`, 13 `signal-item`, 6 `portfolio-pill`) and both inline
SVGs byte-for-byte (168 `<text>`, 38 `<rect>`). The static route still shadows the CMS
one, so nothing changes until it's published.

## 2026-07-10 — One grammar for directive arguments [`master`]

Each directive parsed its own argument line — `splitn(3, '"')`, `splitn(4, '"')`,
`nth(3)`, `rsplit_once(' ')` — with slightly different rules, no error reporting, and at
least one silently wrong result. `infra/directive/args.rs` now defines the grammar once:
a whitespace-separated sequence of bare **words** and `"quoted strings"` that may contain
spaces. Renderers ask for `word(0)` / `quoted(1)` / `rest(1)` instead of slicing.

- **`:::uses-section #f0703c Security and bug bounty`** rendered a section titled
  "bounty" with the colour `#f0703c Security and bug`, because `rsplit_once(' ')` splits
  at the *last* space. Fixed — and the `/uses` page has exactly that heading.
- **A quoted title containing a variant keyword** (`:::callout "info about caching"`) is
  now a title, not the `info` variant. The old prefix split could not tell them apart.
- **An unterminated quote** is reported (`unterminated quote in \`blue "Gateway\``) and
  the block still renders.

The surface syntax is unchanged, so existing posts keep working: verified byte-identical
HTML against the corpus covering every directive.

## 2026-07-10 — Diagnostics name their block; sidebar warnings jump [`master`]

- **Sidebar diagnostics were inert.** `jumpToDiag` only acted on the few checks carrying a
  `headingText`, and the row itself was never clickable — only an optional "fix" button was.
  Rows with a location are now clickable (and keyboard-operable), and a line is preferred
  over a heading because it names the exact block.
- **`jumpToBlock` matched directives by exact source text**, which silently failed whenever
  the editor's re-serialized copy differed from the markdown by a byte. It matches on the
  directive's name + occurrence now.
- **No line-number gutter.** A markdown line number is meaningless in a rich-text editor:
  line 1 is followed by line 3 (the blank separator), and consecutive empty paragraphs have
  no source line at all, so they collide. Rather than ship a misleading gutter, preview
  diagnostics now name the block they refer to (`:::timeline`, `a code block`) and clicking
  one selects that block.

## 2026-07-10 — Diagnostic line numbers were off by every code fence [`master`]

Directives are parsed *after* fenced code is replaced by highlighted HTML, which collapses
many source lines into one — so every diagnostic after the first code block pointed at the
wrong line (the showcase post reported 171 for a problem on line 177). `preprocess_code_blocks`
now returns a line map, and diagnostics are translated back into the author's coordinates.

Verified in a real browser: clicking the diagnostic now selects the timeline block it names.
Outline block rows (callouts, asides, code) jump correctly too — those had been dead since
they shipped, because `jumpToLine` only ever resolved headings.

**Headless note:** the Next *dev* server never hydrates React under headless Chrome (Turbopack's
HMR socket fails and its client uses `eval`, which the report-only CSP flags). A production
build hydrates fine. Verify interactive behaviour against `next build && next start`, not `dev`.

## 2026-07-10 — Directive AST: one parser, no silent drops [`master`]

`:::` blocks are now parsed into a tree (`infra/directive.rs`) before rendering, rather
than scanned inline. There were **two** copies of the depth-tracking scanner: the
top-level preprocessor and `collect_blocks`, used for nested children. The nested one
carried no line numbers and kept only the child name it was looking for — so a typo like
`:::car` inside `:::cards` deleted the block *and its content*, with no warning.

- `directive::parse` returns `(Vec<Node>, Vec<Diagnostic>)` and never fails.
- Nested children carry absolute source lines, so a diagnostic points at the real line.
- Containers declare the children they accept; anything else is reported, not dropped.
- A stray closing `:::` is reported instead of being ignored.
- `render.rs` lost 72 lines and both scanners; renderers now walk the tree.

Verified output-identical: a corpus exercising every directive renders byte-for-byte the
same HTML as before the refactor (15,677 chars).

## 2026-07-10 — Directive diagnostics [`master`]

The `:::directive` language had no error path: every parser ended in `.unwrap_or(…)`,
so malformed input rendered *something* and the author got no signal. `Rendered` now
carries `Vec<Diagnostic>` (1-based source line + message), surfaced in the editor's
preview pane. Never fatal — the block still renders.

- **`:::timeline` silently ate descriptions.** It split on a literal em dash, so
  `2026 site - built this` (hyphen) made the whole line the title and dropped the
  description. It now accepts `—`, `–` and `-`, and reports an entry with no separator
  at all rather than emitting a dangling `—`.
- **`:::timeline` interpolated author text unescaped** while every neighbouring
  directive escaped it. Now escaped.
- **Unknown directives** (e.g. a `:::callou` typo) became a silent blockquote; reported.
- **An unclosed directive** swallowed the rest of the document with no warning; reported.

## 2026-07-10 — DB-backed site theme [`master`]

- **The site theme lived in the admin's own `localStorage`**, so the "site default" only
  ever applied to the browser that set it — every visitor got the built-in default. It
  now lives in Postgres (`site_settings`, migration 0010), served by a public
  `GET /api/theme` and written by `PUT /api/admin/theme`.
- The root layout fetches it server-side and inlines it into the pre-paint boot script,
  so a visitor's *first* paint uses the owner's theme (no flash, no client-side swap).
  Precedence: page override → this tab's navbar override → site default → system.
- **`SiteTheme` validates on the domain side**, because the value is interpolated into an
  inline `<script>` and into CSS custom properties. A theme must be a shipped palette, an
  accent must be `#rrggbb`. Tests cover the injection shapes (`</style><script>`,
  `url(javascript:…)`, named colours, short hex). Verified live: every hostile payload is
  a 400, not a 500.
- **New `auto` theme sentinel** so "follow the visitor's system preference" is an explicit,
  storable choice — otherwise moving the default into the database would have silently
  dropped `prefers-color-scheme` support for fresh installs. Valid as the site default
  only; a page override must name a real palette.
- `page_overrides`: a present-but-empty `{}` means "no override for this page", which is
  how the owner switches off a built-in default; an absent key falls back to it.
- Admin theme page saves to the server and only touches the DOM once the write succeeds,
  so a failed save can't leave the page showing a theme nobody stored.

## 2026-07-10 — CTF write-ups, media library, liquid-glass chrome [`master`]

- **CTF write-up system.** Challenge facts live in the free-form `ctf` metadata block
  (no migration). `postCtf()` validates rather than trusts it: a malformed block degrades
  to "not a write-up" instead of crashing the page, and an unknown difficulty drops just
  that field. `CtfBanner` renders event/platform/category/difficulty/points above the
  prose, difficulty colour-coded off the semantic tokens. Editor meta panel gains a CTF
  section; the block is only persisted when event + category are both set.
- **Media library** (migration 0009). Uploaded filenames are random uuids, so the disk
  can't say what a file was — a `media` table now records url, original name, mime and
  size, and `/api/admin/media` lists and deletes. `StorageBackend` gained `delete`, with
  a path-traversal guard (`upload_file_name`) so a caller-supplied url can never escape
  the upload root. Deletion removes the row first, then the file: better to leak a file
  on disk than keep a library entry pointing at nothing. New `MediaLibrary` modal doubles
  as the editor's image picker (toolbar → "⊟ media").
- **`AppError::Validation`** added and mapped to 4xx at the web edge — previously every
  `AppError` became a 500 and got logged as an internal error.
- **Liquid-glass material** for floating chrome (nav, sheets, command palette, modal,
  FABs). Replaces four hand-rolled `blur(8px)` + hardcoded `rgba(0,0,0,.25)` shadows —
  a black shadow that was wrong in the light/sepia themes — with one `liquid-glass`
  mixin over theme-aware tokens. Author `backdrop-filter` unprefixed only: hand-writing
  `-webkit-` made lightningcss drop the standard property, silently leaving Firefox with
  an unblurred translucent pane that the `@supports` fallback wouldn't catch.
- **Motion pass.** `.reveal`/`.reveal-stagger` existed but were never applied; page
  headers and public list rows now use them. Chart bars rise staggered, nav pills and
  chips lift, the copy button confirms with a pop. All covered by the existing global
  `prefers-reduced-motion` blanket.

## 2026-07-10 — Analytics chart correctness + scale-proof tag row [`master`]

- **Status chart y-axis fixed.** Bars were sized against the full chart box while the
  gridlines were inset by the x-label strip, so the tallest bar broke through the top
  line that named its value. Bars now live in a `.dd-stack-plot` area; the plot, the
  gridlines and the drag overlay all derive from one `--dd-axis-h` token.
- **Bars scale to a rounded axis maximum** (`niceAxisMax`) instead of the raw max, so
  the tallest column no longer runs into the top gridline. The gridline *step* is what
  gets rounded, so a max of 1001 yields a 1200 axis rather than wasting half the chart
  at 2000.
- **Y-axis ticks moved into a left gutter** (`--dd-axis-w`); they were pinned to the
  right edge where the last column covered them. Drag-to-zoom now measures a dedicated
  `.dd-chart-body` so the gutter can't offset the selection.
- **Heatmap carries raw counts.** `Heatmap` gained a `counts: Vec<Vec<i64>>` beside the
  0..4 `rows` levels — the widget could shade a cell but never say what it meant. Cells
  now show real visit counts, the peak cell is outlined, and a summary line states the
  busiest slot, peak hour and window total. Tests pin the Postgres `dow=0` (Sunday) →
  last-row remap and counts/levels agreement.
- **New-vs-returning** leads with the returning rate and renders a real empty state.
- **Tag rows are bounded.** The blog tag filter listed every tag alphabetically forever;
  it now ranks by post count, shows 12, and collapses the tail behind `+N more` (an
  active tag from the tail stays pinned). Extracted as `components/ui/TagChipRow.tsx`
  once a third caller wanted it.

## 2026-07-08 — Post likes + prev/next polish [branch `feat/engagement-extras`]

- Anonymous per-visitor **like** on posts. Backend: `reactions` table (migration
  0008), unique per `document/kind/reactor` so a like is a toggle; `GET`/`POST
  /api/posts/:slug/reactions` (rate-limited, kind allow-list `["like"]`, no IP
  stored). Frontend: a floating bottom-left heart FAB (balances the reading dial
  on the right) with optimistic toggle + a 6-heart burst on like, keyed off a
  stable `reactorId` in localStorage.
- **Prev/next post cards** refreshed: surface cards with direction arrows that
  slide on hover, uppercase mono direction labels, hover lift, 2-line title clamp.
- **Editor code-block inspector** gained `wrap` + line-number toggles. New fence
  attrs `wrap="true"`/`linenos="false"` round-trip TipTap → markdown → comrak,
  which emits `.code.wrap`/`.code.nolines`; the editor node view mirrors them live.

## 2026-07-08 — Editor fixes: back-to-back blocks + directive pickers [branch `feat/engagement-extras`]

- **Fixed:** couldn't insert the same/any directive block twice in a row. The atom
  node was left NodeSelection-selected, so the next insert replaced it; now each
  insert appends a trailing paragraph so the cursor lands after the block.
- **Directive pickers:** the `cards` "color" and `tabs` "domain" fields were
  free-text mapping to CSS classes (no hint of valid values). Both are now colored
  swatch-pill pickers (gateway/queue/worker/delivery/scheduler/admin;
  dist/sysdes/micro/rust/perf/dsa); the `admin` card role is now fully styled.

## 2026-07-10 — PWA (installable + offline)

- Web app manifest (`/manifest.webmanifest`), brand icons (192/512/maskable/apple),
  theme-color, and an `/offline` fallback page.
- Service worker: network-first for navigations (a blog must never serve stale posts),
  cache-first for content-hashed `/_next/static` + icons, and API/admin never cached.
  Registered in production only so it doesn't fight Next's HMR in dev.

## 2026-07-10 — Footnotes as Tufte sidenotes

- Markdown footnotes (`[^n]`) now render as **sidenotes**: comrak's footnote refs are
  hoisted client-side into numbered markers plus a note that floats into the reading
  column's right margin on wide screens, and expands inline (click the marker) on
  narrow screens / solo layouts. The bottom `<section class="footnotes">` is removed.

## 2026-07-09 — Diagram theming [branch `feat/engagement-extras`]

- **Mermaid** refined toward the hand-SVG look (flowchart config + SVG-internal CSS:
  soft-square nodes, thin borders, mono labels, smooth edges, muted arrowheads).
- **Portfolio hand-SVGs** (NotiQ arch + ERD, db-labs, genuine-dev) made theme-adaptive:
  every hardcoded hex/rgba moved into inline `style` with `var()`/`color-mix`, so the
  diagrams follow light/dark/sepia instead of rendering dark boxes on light themes.

## 2026-07-09 — Reading polish + theming fixes [branch `feat/engagement-extras`]

- **Mermaid diagrams** now render in the app's own palette + mono font (driven from
  CSS vars via `theme: base` + `themeVariables`) instead of Mermaid's default theme,
  so they blend into posts; container reset (no code-block chrome), centered, accented actors.
- **Reading experience**: styled blockquotes, h3/h4, `<hr>`, list markers, table headers,
  quiet accent link-underline on hover, on-brand text selection.
- **Theme-aware `color-scheme`** so native date/time pickers + controls match the active
  theme everywhere (was hardcoded dark → wrong on light/sepia); datetime-local covered.
- **Timeline** redesigned with a vertical rail + hover dots.
- **Admin content rows** are click-to-edit (interactive cells stopPropagation).
- Slash-menu scrollbar hidden (consistency when pressing `/`).

## 2026-07-09 — Editor blocks + fixes [branch `feat/engagement-extras`]

- New directive blocks: **Pull quote** (`:::quote "attrib"`) and **Details / spoiler**
  (`:::details "summary"`, native `<details>` — also the primitive for CTF spoilers).
  Full round-trip (render + tested), structured editor forms, insert-menu entries.
- Directive editing cards now preview their accent colour live (callout variant /
  aside purple / quote blue), fixing "block colours don't change" in the editor.
- Card accent picker uses **colour names** (blue/teal/green/purple/amber/pink) matching
  their swatches; active swatch fills with its colour. Added a stable `--teal` token so
  a "teal" swatch never inherits the topic accent (which was showing orange on rust posts).
- Blocks can be inserted back-to-back (trailing paragraph after atom insert).
- Scrollbars hidden everywhere except the editor typing pane; fixes sidebar width jump.

## 2026-07-08 — Callout color variants [branch `feat/engagement-extras`]

- `:::callout` gained color families — `note` / `info` / `tip` / `warn` / `danger`
  / `success` — via an optional leading keyword (`:::callout info "…"`). The color
  is the only signal (no icons, no labels — matching the mono/minimal UI); absent
  keyword = the historical amber `warn` look, so existing callouts are unchanged.
  Backend emits `.callout.callout-<variant>` (tested, tolerant of legacy icons);
  the inline directive editor picks the family with colored swatch pills.

## 2026-07-08 — Global motion + interaction system [branch `feat/engagement-extras`]

- A shared motion vocabulary (`--ease-out`, `--ease-spring`, `--dur-1/2/3`) plus a
  global interaction layer: one accent `:focus-visible` ring, subtle press feedback
  on interactive controls, opacity-only route-entrance fades (keyed by path, so
  fixed chrome keeps its containing block), and staggered card-grid reveals — all
  behind a `prefers-reduced-motion` kill-switch. Adds polish without changing style.

## 2026-07-08 — Feeds + security hardening (roadmap)

- **JSON Feed + per-tag RSS** — new `/feed.json` (JSON Feed 1.1) alongside the RSS
  feed; both accept `?tag=` to scope to one tag, and the RSS items now carry
  description + `pubDate`. Autodiscovery `<link>`s added (site-wide JSON feed;
  per-tag RSS on `/tags/:tag`).
- **Security hardening** — `/.well-known/security.txt` (RFC 9116); a **report-only
  CSP** + `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`,
  `Permissions-Policy` via `next.config`; a backend `/api/csp-report` sink that logs
  violations (so the policy can be tuned before enforcing); and **`cargo audit` +
  `npm audit`** added to CI (also fixed the CI `push` trigger — it was on `main`, repo
  is `master`).
- Verified copy-code buttons are already emitted on every code block (renderer
  `.ccopy` + `DocInteractive`), with a test — roadmap "verify" satisfied.

## 2026-07-08 — Editor authoring improvements

- **Series + tag pickers** — the series name autocompletes from existing series and
  suggests the next part number (no typos that split a series, no dup/skip parts);
  tags offer one-click chips of your existing tags.
- **SEO block** — per-post meta description, social (OG) image, canonical URL, and a
  noindex toggle, wired into the post page's `generateMetadata` (falls back to
  summary/cover). Plus **cover-image alt text** (accessibility + SEO).
- **Zen mode** — a distraction-free toggle that removes *both* editor side panels
  (status-bar button + ⌘K → "Zen mode"), replacing the old per-panel focus collapse.
- **Small wins** — the series field is scoped to posts; a "↻ from title" link
  regenerates the slug.
- **Series admin view** (`/admin/series`) — every series grouped with its part list +
  status and **gap / duplicate-part warnings**; each part links to its editor.

## 2026-07-07 — Fix: article reading-width flash (FOUC)

- Articles briefly rendered at the default column width then snapped to the reader's
  saved width. Moved the reading width/focus application into the pre-paint boot
  script (`lib/theme.ts`, alongside the theme boot), so `data-prose-width` is set on
  `<html>` before first paint — no more wide→narrow jump.

## 2026-07-07 — Analytics dashboard (first-party, Datadog-style) [branch `feat/analytics-dashboard`]

A full observability-style analytics dashboard over first-party data — no third-party
tracker. Built in phases:
- **Capture (migration 0007).** `request_logs` — server metrics recorded by an axum
  middleware off the request hot path (a background writer task; masked IPs, 90-day
  retention). `page_views` — first-party page-view beacons the frontend posts on
  page-hide (`components/Analytics.tsx` → `POST /api/analytics/collect`), enriched
  server-side with referrer class, device (from UA), and a non-identifying daily
  visitor hash. No IP is stored for page views. Dev seed generates ~60 days of
  representative data (`infra/seed_analytics.rs`, debug-only).
- **Query API (JWT-guarded).** `/api/admin/analytics` assembles the dashboard payload
  (stat cards with deltas + sparklines, status-code timeseries, top paths, traffic
  heatmap, new-vs-returning, top content with read-time + trend, sources, devices,
  referrers, countries) honoring range + compare params; `/logs` (filterable tail);
  `/health` (real component status). Infra widgets are derived from real request logs
  (p95 via `percentile_cont`, error rate, uptime), not decorative gauges.
- **Dashboard UI** at `/admin/settings/analytics` (Analytics nav card enabled): the
  toolbar, window/range + compare controls, and three tabs (Overview / Content / Logs)
  styled to the mockup.
- **Interactions.** Live-tailing logs; a **+Widget** catalog (Top Referrers/Countries,
  New vs Returning) with a per-widget **⋯ menu** (Remove + **iOS-style discrete size
  presets** — each widget only offers the sizes that fit its content, no free resize);
  an **Auto-arrange** button; **drag-to-rearrange** with vertical auto-compaction; and
  **drag-to-zoom** on the status chart. Built on **react-grid-layout 2.x** (the
  React-19-ready rewrite that drops `findDOMNode`); layout persists to localStorage.
  Charts/heatmap scale to fill their tile; data tables scroll; the grid measures the
  full container width (no right gap). Distribution widgets (sources / devices /
  countries) render as **donut charts with hover** (label + % in the centre) and toggle
  to a **list** view; both fold a long tail into an "Others" bucket.
- **Status strip** shows the real stack (API, Postgres via `select 1`, mailer config),
  not the mockup's fictional CDN/job-queue.

## 2026-07-07 — Series tab, list-page consistency, navbar polish

- **Series is a top-nav tab** next to Articles/Projects/About (`Nav.tsx`); the
  redundant "Series →" button was dropped from the Articles header. `/series` now
  renders in the shared flush-list table style used by /projects (`SeriesList.tsx`,
  new `series` variant in `ListTableHead`).
- **Tag detail pages use the articles table.** New shared `ArticleTable.tsx` renders
  a filtered article list identical to /blog (topic bars, series pills, tags); wired
  into `/tags/[slug]`. Both tag and series detail pages moved their "← all …" back
  navigation from the page bottom into the header (consistent placement).
- **prev/next now works for projects too.** Backend adjacency is scoped to the doc's
  kind (`repo::get_adjacent_docs`, was post-only), so project case studies get real
  prev/next within projects; the article footer routes links + the "back to …" label
  by kind (`DocArticle.tsx`) instead of always pointing at /blog.
- **Renamed "Polybar" → "Navbar"** everywhere (the OSS name clash): route
  `/admin/settings/navbar`, `NavbarTray`/`Navbar*` widgets, `lib/navbar*`, settings
  labels, and CSS classes.
- **Series "Part N/total" is gap-proof** — the total now comes from the highest
  authored part number, not the count of published parts, so deleting a middle part
  (or leaving one as a draft) no longer shows "Part 8/7" (`WritingIndex.tsx`). Series
  membership is metadata-derived and `documents` deletes cascade to comments /
  revisions / tag links, so removing a part leaves no orphans and prev/next self-heals.
- **Navbar tray fixes** — removed the redundant "Set a line in Settings" prompt (the
  status widget now renders nothing until a line is set, configured only in the admin
  panel); collapsed the doubled `||` separator that the empty widget left behind.
- **Unified navbar icon language** — replaced the mixed glyphs (◐ ● ▶ ❚❚ ↺ ‹ ⌕) with one
  consistent stroke-SVG set (`components/navbar/icons.tsx`, all `currentColor`): moon/sun
  appearance, play/pause/reset timers, magnifier search, animated chevron toggle. Icon
  buttons are now uniformly circular, and timers stay muted at rest — only the running
  timer takes the accent, so the tray no longer reads as several always-on highlights.

## 2026-07-06 — Author-defined topics (no code edit to add one)

- **Topics are now open-ended.** The editor topic field became a combobox — a
  free-text input with autocomplete of the curated topics plus one-click chips and a
  live color swatch (`editor/EditorMetaTab.tsx`). Type any new topic and it sticks.
- **Every topic gets a stable accent.** `topicColor` now falls back to a deterministic
  hue derived from the topic name (`lib/topic.ts`), so an author-invented topic is
  colored consistently across list bars, pills, and filter cards without editing the
  curated `TOPIC_COLORS` map. Curated topics keep their hand-picked colors.
- **/blog filter cards are derived from posts.** `WritingIndex` builds the topic cards
  from topics actually in use (curated order first, custom ones sorted after) instead
  of the hardcoded `TOPIC_KEYS`, so a new topic appears as a filter automatically.
  The `.stat-cards` grid already auto-wraps, so many topics flow to new rows.
  - Known limitation: the per-page *theme accent* override for post pages (`data-topic`)
    still only shifts the whole-page accent for curated topics; custom topics render
    their own bar/pill/card color but leave the page accent at the site default.

## 2026-07-04 — Pre-launch hardening + Hetzner deploy (low-footprint)

- **Anti-spam** — public POST endpoints (comments, newsletter subscribe) now have an
  in-memory per-IP rate limiter (`infra/ratelimit.rs`, keyed off `X-Forwarded-For`; 429 on
  breach) and a hidden **honeypot** field (`website`) wired through the forms + API; filled
  honeypots are accept-but-dropped. Added `ApiError::TooManyRequests`.
- **Real mailer** — `AppMailer::from_env()` sends via **SMTP** (`lettre`, rustls, STARTTLS)
  when `SMTP_*` + `MAIL_FROM` are set, else logs (dev). Replaced the two `LogMailer` call
  sites; `AppError::Mail` variant.
- **SEO** — `app/icon.svg` favicon, `app/robots.ts` (disallows `/admin`, points at the
  backend sitemap), and root `metadataBase` + title template + default OG/RSS metadata.
  Per-post Twitter card set to `summary` (no images by choice).
- **Footprint** — Rust release profile `opt-level="s"` + `strip=true` (+ existing lto/1
  codegen unit) → **6 MB** binary; backend image on **distroless cc-debian12:nonroot**
  (glibc + ca-certs, no shell); DB pool 10→5 (env-overridable). `docker-compose.prod.yml`
  gets `mem_limit`s (pg 512 / fe 512 / be 256 / caddy 64 MB), Postgres `shared_buffers`
  tuning, `NODE_OPTIONS=--max-old-space-size=384`, an **uploads bind-mount** (survives
  redeploys), and `SMTP_*` env passthrough.
- **Deploy correctness** — Caddy now routes `/uploads/*` to the backend; frontend Docker
  bakes `NEXT_PUBLIC_SITE_URL` from `SITE_URL`; compose images configurable via
  `BACKEND_IMAGE`/`FRONTEND_IMAGE`. New **`docs/DEPLOY.md`** Hetzner runbook (provision →
  DNS → `.env` → uploads chown → build/pull → smoke test → backups). `.env.example` updated.

## 2026-07-01 — NotiQ case study: engineering-depth curation

- Folded the advanced roadmap track (algorithms, Rust internals, distributed correctness)
  into the existing **engineering depth** tabs on `/projects/notiq` — presented as built work,
  not a plan (no "phase N" / "next step" framing), per portfolio voice.
- **Curated for signal:** dropped table-stakes items (row-level tenancy, workspace-with-proto,
  CancellationToken shutdown, per-service pool sizing, min-heap, sliding-window, Bloom dedup);
  added marquee techniques — Raft election, fencing tokens, CRDTs, HLC, hinted handoff, quorum
  R+W>N, Jepsen check (dist); loom, typestate, sans-IO SWIM, unsafe SPSC, zerocopy, proc-macro,
  proptest (Rust); phi-accrual, Merkle anti-entropy, HRW + bounded-load hashing, count-min/HLL,
  W-TinyLFU, t-digest, cuckoo filter (algorithms); adaptive concurrency limits (sys design);
  P2C load balancing across delivery replicas (perf). Dropped hedged requests as a poor fit —
  hedging duplicates delivery side-effects and contradicts the at-least-once/idempotency story.
- **Consistency:** idempotency pre-screen is now a **cuckoo filter** end to end (service card,
  ERD, stack crate) — more impressive than Bloom and no longer self-contradictory.
- Admin comment moderation temp page removed.

## 2026-07-01 — `/blog` rows show series membership

- Article rows in a series get a **`Part N/total` pill** (next to the `new` badge) linking to
  the series page; totals come from `groupSeries(initialPosts)`. The pill `stopPropagation`s so
  it navigates to the series, not the post. Non-series rows are unaffected.

## 2026-07-01 — Footer nav (global Series/Tags discoverability)

- **`Footer`** gains a nav row — Articles · Projects · Series · Tags · About — so `/series`
  and `/tags` have a global entry point (previously only reachable contextually).

## 2026-06-29 — Editor: code-block line numbers (pinned gutter)

- **`CodeBlockMeta` node view** — renders code blocks as a non-scrolling line-number
  **gutter** beside a horizontally-scrolling code area (`.cb-wrap > .cb-gutter + .cb-scroll >
  pre > code`, contentDOM = `code`). Keeping the gutter outside the scroll container pins the
  numbers while long lines scroll (verified by scrolling the code area — gutter stayed put).
  A shared px line-height (`--cb-line`) aligns the smaller-font numbers to code rows; the
  trailing-newline empty line isn't counted. Lowlight highlighting still decorates `code`.
- Replaced the earlier widget-decoration prototype (`CodeBlockLineNumbers`, removed), which
  numbered lines but scrolled with the code. Verified on a throwaway unauthenticated editor
  page (since `/admin/*` is gated), then removed.

## 2026-06-29 — Editor: de-duplicate toolbar controls

- **Toolbar is now formatting-only.** Removed the duplicated controls: the code-block
  **language + filename** inputs (the contextual side **inspector** already owns these when a
  fence is selected) and the **Save draft / split** buttons (the bottom **status bar** owns
  document actions). Dropped the now-unused `onSaveDraft` / `saving` / `showPreview` /
  `onTogglePreview` props from `Toolbar` and `RichEditor` and the `EditorForm` call site.
- **Follow-up (done):** WYSIWYG code blocks now get line numbers — see the entry above.

## 2026-06-29 — Mermaid/KaTeX verified + tag landing pages

- **Mermaid + KaTeX** — confirmed the `:::mermaid` (`pre.mermaid`) and `:::math`
  (`.math-block[data-math]`) renderer output hydrates via `DocInteractive`. Added a Mermaid
  call-graph to parser part 2 and a KaTeX binding-power formula to part 4 as live examples
  (screenshots verified the SVG + typeset math render).
- **Tag pages** — `/tags` index (counted chip cloud) + `/tags/:slug` (posts with that tag,
  topic-accented rows reusing the series-part style). `lib/tags.ts` derives counts/posts from
  `getPosts()`; tags matched verbatim (already URL-safe). The article rail tags now link to
  `/tags/:slug`.

## 2026-06-29 — Series landing pages (`/series`, `/series/:slug`)

- **`/series` index** — cards (one per series) with topic accent bar, part count, total
  reading time, and the part-1 summary. **`/series/:slug`** — ordered Part 1…N list with
  per-part summaries + read time and a back link.
- **Derivation** — `lib/series.ts` groups published posts by `metadata.series.name`
  client-side from `getPosts()` (no backend change), `seriesSlug()` for URLs; parts sorted
  by `part`, series by size. Generalizes — picked up the existing lock-free series too.
- **Discoverability** — the post `SeriesBanner` name now links to `/series/:slug`, and the
  Articles panel header has a `Series →` button (`.admin-toolbar` + `.btn ghost`). Pages use
  the default padded shell + footer (no `AppChrome` change needed).
- **Index title** — `/series` header is "Series" eyebrow + "Multi-part deep dives" title
  (was a redundant "Series / Series").
- **Footer fix (global)** — `.page` (the main content element) now `flex: 1 0 auto` so short
  pages push the footer to the viewport bottom instead of floating it mid-page; applies to
  every default-shell route.

## 2026-06-29 — Compiler/parsing series seed + `compilers` topic + nested TOC

- **Seed** — added an 8-part series "Crafting a parser in Rust" (`crafting-a-parser-*`),
  a parsing deep-dive (lexer → recursive descent → AST → Pratt → error recovery →
  ambiguity → resilient/incremental → testing/fuzzing) using the directive library
  (`:::aside`/`:::callout`/`:::cards`/`:::timeline`) and `filename`/`highlight` code blocks.
  Inserted via `seed_missing`; existing content untouched.
- **`compilers` topic** — new first-class topic (amber `#e0a92e`): added to `lib/topic.ts`
  (`TOPIC_COLORS` / `TOPIC_CSS_CLASSES`), the `$topics` SCSS accent map, and `.t-compilers`.
  Drives the topic bar, eyebrow, pill, and `[data-topic]` article accent.
- **Nested TOC** — the article left rail ("On this page") now nests h3s under their parent
  h2 (`nestTOC` in `DocArticle`) with an indented child rail (`.toc-children`) instead of a
  flat indent. Scroll-spy unchanged (children keep `.toc-link`).

## 2026-06-29 — Articles rows match projects rows

- **Summary line** — `/blog` rows now render `pt-summary` (the post summary), matching the
  `/projects` row anatomy + the mockup writing index, so both pages share row dimensions.
- **Status strip** — articles strip switched from `published` (green) to `muted` so the
  left strip reads the same as projects (subtle tick + full-height topic bar); public lists
  only ever show published posts, so the green tick carried no extra signal.
- **`new` badge** — `.pt-title-row .pt-title` no longer flex-grows (and the row is
  center-aligned), so the badge sits right after the title text instead of being pushed to
  the far edge of the fixed-width title column.

## 2026-06-29 — Public list tables: flat (admin-blend) styling pass

- **Blend with background** — dropped the `--surface`/`--surface2` band fills on
  `.list-page-top`, `.pc-header`, the pagination band, and the year-row so the lists sit
  flat on the panel `--bg` like the `/admin` content table; borders remain as the only
  separators.
- **Balanced columns** — `.post-table--public` now uses `table-layout: fixed` with
  per-variant widths (articles: title 52% / meta 16%; projects: title 46% / meta 18%) so
  the title no longer swallows the row and the meta columns spread evenly across the right
  instead of bunching at the edge.
- **Status tick** — thinner + taller (`--bar-status-w` 2→1px, height 13→16px) to match the
  mockup's strip; consolidated the `--bar-*` geometry vars to a single source on
  `.pt-cell--bars`.
- **Removed dead rule** — the legacy `.year-row` flex/`surface2` rule (old card layout) was
  matching the new table `tr.year-row`, forcing `display: flex` and a half-width gray band;
  layout now lives entirely on `.year-row-inner`.

## 2026-06-29 — Fix public list-table gutter + bar/text overlap

- **Gutter alignment** — `/blog` + `/projects` table content bled to the raw panel edges
  (accent bars + titles flush at `x:0`) while the header band, count bar, and pagination
  were inset. Introduced a single `--list-gutter` (20px desktop, `--gutter` on mobile) on
  `.wri-shell` / `.projects-shell` and applied it to `.list-page-top`, `.pc-header`,
  `.post-list`, and the pagination band so every left edge lines up — like the admin table
  sitting within the page `--gutter`.
- **Title/bar overlap** — `.pt-cell--bars .pt-cell-inner` left padding used
  `calc(var(--bar-status-w) + var(--bar-gap) + var(--bar-topic-w) + 11px)`, but those vars
  were only set on `.content-bars` (a *sibling* of the inner), so the calc was invalid and
  padding silently fell back to 14px, letting titles render under the accent bars. Defined
  the `--bar-*` vars on the shared ancestor `.pt-cell--bars` so the calc resolves (34px) and
  text clears the strips.

## 2026-06-29 — Public lists match admin post-table

- **`/blog` + `/projects`** — replaced flex/grid list rows with `<table class="post-table post-table--public">`
  (same markup as admin minus checkbox): `pt-cell--bars` dual strips, `pt-cell-inner` with
  `pt-title` / `pt-slug` / `pt-tags`, `admin-topic` / `admin-date` / `row-actions` meta cells.
- **Column balance** — `colgroup` with `col-title` (`width:100%; max-width:0`) and `col-meta`
  (`width:1%`) so meta columns size to content and the title column no longer swallows the row.
- **`ListTableHead`** — renders `<thead>` inside the shared table; **`ProjectCard`** — `<tr>` row
  with admin link styling (`ra` buttons); removed unused `list-grid` / `list-table-head` CSS.

## 2026-06-29 — List header bars + strip spacing

- **`.status-strip` / `.content-bars`** — status tick thinned to 2×13px (centered);
  gap between status and topic strips increased to 18px; fixed `content-bars` width
  (23px) so header and row bar columns align.
- **`.list-table-head`** — transparent background (blends with page `--bg` like admin
  `post-table th`); header shows visible muted dual-bar placeholder instead of
  `visibility: hidden` spacers.

## 2026-06-29 — Projects list: stack chips in main column

- **`ProjectCard` / `ListTableHead`** — tech stack chips moved under title/description
  in `lrc-main` (same pattern as article tags on `/blog`); dropped dedicated stack
  grid column so rows breathe — columns are now project · topic · status · links.
- **`.list-grid--projects`** — `--list-grid-cols` reduced to four tracks
  (`minmax(0, 1fr) 6.5rem 6.5rem 9rem`); project rows use slightly taller padding
  (`12px` vertical).

## 2026-06-29 — Content row bars + list column balance

- **`.status-strip` / `.content-bars`** — status tick fixed at 16px (short centered
  tick, not 50% row height); gap between status and topic strips increased to 13px
  for clearer separation per mockup.
- **List grid tracks** — wider meta columns: articles `6.5rem / 6rem / 4.5rem`
  (topic / date / read); projects `6.5rem / 6rem / minmax(7rem, 1.25fr) / 9rem`
  so title column yields room to topic, status, stack, and links.

## 2026-06-29 — Articles/projects list column grid

- **List rows + headers** — shared CSS grid (`list-grid--articles` / `list-grid--projects`)
  on `ListTableHead` and `wri-post-row` so date/read (and project status/stack/links)
  sit in fixed columns instead of being squeezed in the title/footer flex row.
- **Articles** — grid: `minmax(0, 1fr) 5.5rem 4rem`; date and read right-aligned.
- **Projects** — grid: `minmax(0, 1fr) 5.5rem minmax(6rem, 1.2fr) 8.5rem`.

## 2026-06-29 — Articles/projects list topic column

- **`ListTableHead` / `WritingIndex` / `ProjectCard`** — topic column added between
  title and date/status on `/blog` and `/projects`, matching admin content table.
  Colored mono `admin-topic` text via `topicColor`; projects fall back to first
  stack item in project accent when metadata has no topic.
- **SCSS** — `--list-grid-cols` extended with 5rem topic track on both list variants.

## 2026-06-29 — Content row bar gap

- **`.content-bars`** — gap between status tick and topic bar restored to 5px (was 3px;
  original mockup spec) so the two strips read as distinct without crowding the topic color.

## 2026-06-29 — Articles/projects list column headers

- **`ListTableHead`** — shared div-based column label row (`list-table-head`) on `/blog`
  and `/projects`, placed below `pc-header` and above scrollable `post-list`. Uses the
  same mono 10px uppercase faint typography as admin `post-table th`; invisible
  `content-bars` spacer aligns labels with row accent strips (no checkbox column).
- **Articles** — columns: title / tags · date · read; dates formatted `Mon YYYY`
  (mockup) instead of ISO.
- **Projects** — columns: project · status · stack · links.

## 2026-06-29 — Post detail TOC: integrated sidebar, no collapse

- **Article TOC** — removed `RailToggle` / `data-rail-shell` from `DocArticle`; post
  sidebar no longer collapses to a thin rail.
- **`.toc-col`** — transparent background (matches page `--bg`) with a subtle divider
  instead of `var(--surface)` gray panel; scroll-spy and TOC links unchanged.
- **SCSS** — rail-collapse rules apply only to about profile and admin filter rails.

## 2026-06-29 — Articles/projects rows + title bar match admin content

- **Page header** — `list-page-top` and `admin-page` share compact `PageHeader` treatment
  (10px eyebrow, 20px title, center-aligned toolbar row) per admin content mockup.
- **Row strips** — `ContentRowBars` status tick widened to 3×18px with `color-mix` muted
  status tones; topic bar stays 3px full-height; bars flush left, body padding aligned with
  admin `pt-cell-inner`.
- **Row titles** — `wpr-title` at 13px (admin `pt-title` size); project rows drop mono
  `pc-name` override in the list context.

## 2026-06-29 — Articles/projects: full-width top filters (no side rails)

- **Writing index (`/blog`)** — removed left `filter-col` sidebar; topic stat cards,
  tag chips, search, and sort live in `list-page-top` (same pattern as admin content
  toprow layout). No `RailToggle` / `data-rail-shell`.
- **Projects (`/projects`)** — removed left `proj-filter` sidebar; status stat cards
  and stack chips in top filter row; `projects-shell` is single-column flex like
  `wri-shell` / `admin-page`.
- **SCSS** — `wri-shell` and `projects-shell` no longer use two-column grid; rail
  collapse rules apply only to post/about/admin sidebars.

## 2026-06-29 — Content row bars: admin mockup + flush project list

- **Admin content table** — reverted to mockup: single 3px `admin-row-bar topic-bar` in
  `pt-cell` (no `ContentRowBars` / status strip). Checkbox column unchanged.
- **`ContentRowBars`** — writing index (`/blog`) and projects (`/projects`) only: short
  status tick + gap + full-height topic bar.
- **Projects list** — flush rows via `post-list` + `wri-post-row` (gap 0, border-bottom)
  instead of spaced rounded `project-card` boxes; status/topic bars match articles.

## 2026-06-29 — Articles/projects top filters + flush list rows

- **Writing index & projects** — removed left filter sidebars; stat cards + tag/stack
  chips in a top filter row (same pattern as admin content list). Shells are
  single-column full-width with scrollable `post-col` list below.
- **`ContentRowBars`** — status tick (2×12px) + gap + full-height topic bar on
  article and project rows only; admin table rows keep a single `admin-row-bar`.
- **Projects list** — flush `wri-post-row` rows (no card gap/border); `ProjectCard`
  refactored to shared row markup.

## 2026-06-29 — Editor select styling + admin filter layout preference

- **`UiSelect` component** — thin wrapper applying `mf-input` select styling (custom
  chevron) with optional `inline` prop for compact toolbar sizing. Toolbar code-block
  language picker and inspector language field now use it; filename input uses
  `mf-input` pattern.
- **Admin content filter layout preference** — `adminPrefs.filterLayout` in
  localStorage (`toprow` default | `sidebar`). Settings page toggle (same pattern as
  reading width). Admin list reads pref and renders stat cards + chip row or a
  collapsible filter sidebar (`AdminFilterPanel`) matching the writing index rail.

## 2026-06-29 — Editor tools: collapsible rails, bubble menu, inspectors, slash menu

- **Collapsible editor sidebars (real space reclaim).** Both the left file tree and
  the right panel now collapse to a thin strip with a reopen chevron (persisted in
  localStorage). Fixed the left tree's old no-op collapse. Added a **Focus** toggle
  that drops both rails for distraction-free writing.
- **Bubble menu** (`@tiptap/react/menus`) — floating inline-format toolbar on text
  selection: bold/italic/strike/code, link, H2/H3/quote/bullet. Hidden for code
  blocks, images, and directive nodes (those use the inspector).
- **Contextual element inspector** — selecting an **image** (alt/title/replace),
  **code block** (language/filename/highlight lines), or **link** (url/remove) makes
  the right panel *take over* with that element's settings (a `‹ panel` returns to
  the tabs). No new permanent tab — the inspector reuses the panel only when
  something configurable is selected.
- **Slash (/) menu** (`@tiptap/suggestion` + a React popover) — type `/` at the
  start of a line to insert headings, lists, quote, code block, divider, table, and
  every `:::` directive (callout, aside, cards, tabs, …) with arrow/enter nav.
- Also defined the `.btn` `primary`/`ghost`/`danger` variants used across modals.

## 2026-06-29 — Themed discard dialog

- Replaced the editor's native `window.confirm("Discard unsaved changes?")` with a
  reusable themed `ConfirmDialog` (`components/ui/`) matching the modal UI — backdrop
  / Escape to cancel, focused confirm, danger styling. Also defined the missing
  `.btn` variants (`primary`/`ghost`/`danger`) so all modals (publish + confirm)
  have proper visual hierarchy instead of all-accent buttons.

## 2026-06-29 — Editor revision history (Phase 5)

- **Git-like version history** for documents. Every admin save snapshots the doc
  into a new `document_revisions` table (migration `0006`), **deduped** (skips no-op
  saves) and pruned to the newest **50** per document. Linked by the stable
  `documents.id`; cascades on delete.
- **Backend:** `repo::insert_revision/list_revisions/get_revision`; `save` snapshots
  after upsert (a revision-write failure never fails the save); read endpoints
  `GET /api/admin/docs/{slug}/revisions` and `…/revisions/{id}` (JWT-guarded).
- **Editor:** a new **History** tab (alongside Meta/Outline/Diagnostics) lists
  versions newest-first; opening one shows a line **diff** (via `diff`) against the
  current draft in a wide modal, with **Restore this version** — which loads the
  snapshot back into the editor as unsaved changes (non-destructive; saving creates
  a new revision). History refetches after each save.
- Verified end-to-end: 4 saves (incl. a no-op + a publish) → 3 deduped revisions,
  correct ordering, snapshot fetch, and cascade delete. 22 backend tests pass.
- Docs: ER diagram + ADR-017; ROADMAP Phase 5 "Revision history" → ✅.

## 2026-06-29 — Collapsible sidebars

- **Admin settings rail collapses to icons-only** (`AdminSettingsShell` +
  `AdminSettingsNav`): a `«`/`»` toggle, persisted in `localStorage`
  (`adminNavCollapsed`). Reworked sizing to proper icon-rail proportions — larger
  icons/labels, a 66px collapsed strip with inset rounded hit areas, and `title`
  tooltips so labels are still reachable. Mobile keeps the horizontal chip nav.
- **Content rails collapse too** — post TOC, writing/projects filters, and the
  about profile. A self-contained `RailToggle` (in `components/ui/`) flips
  `rail-collapsed` on the closest `[data-rail-shell]` and persists per-rail, so it
  works inside both server (post/about) and client (writing/projects) shells.
  Collapsing hides the rail to a thin strip with a reopen chevron, giving the main
  column full width. Desktop-only (≥761px); the toggle is hidden on mobile.
- *Design note:* icon navs collapse to icons (admin); content rails collapse to a
  hide/show strip — the right pattern for each rather than forcing icons onto
  text-only rails.

## 2026-06-28 — UI fixes + session theme + mockup polybar screens

- **Side-panel scrollbars hidden:** the panel-page rails (`.about-sidebar`,
  `.toc-col`, `.proj-filter`, `.filter-col .fc-body`) scrolled independently and
  showed the default browser scrollbar right next to the main column's — now
  hidden via `ui-scrollbar-hidden` (still wheel/trackpad scrollable). Added
  `.post-list`/`.projects-scroll` to the thin `ui-scrollbar` set.
- **Home 5-colour divider spans the full shell:** the hero block no longer caps
  its whole width at 680px; only the hero *text* (eyebrow/h1/meta-row/lead) is
  capped, so `.divider5` (and the grids below) go full-width.
- **Two-tier theme persistence (`lib/theme.ts`):** the navbar polybar theme/accent
  picker now applies a **session-only** override (`sessionStorage`) that resets on
  a new session; admin theme settings remain the **permanent** default
  (`localStorage`), and an admin save clears any session override. Resolution order
  is session → permanent → system; boot-script DOM setters are now DOM-only so a
  session theme never leaks to `localStorage`. Wired `PolybarAppearance` +
  `PolybarThemePreview` to the session helpers.
- **Mockup (`docs/mockups/ui-ux-mockup.html`):** added **Polybar tray** and
  **Admin — polybar** screens (collapsed rail + expanded tray + widget reference;
  widget enable/rail/order settings table). Synced the admin settings left-nav
  (content: Posts/Projects/Scheduled · site: Theme/Settings/Polybar/Analytics) and
  noted the permanent-vs-session theme model on the Theme screen.

## 2026-06-28 — Polybar notification click fix

- Notification dropdown items use `router.push` + mark-read instead of `<Link onClick={close}>`; outside dismiss listens on `click` (not `mousedown`) and the rail pill allows overflow while open so the panel receives pointer events.

## 2026-06-28 — Content row status + topic bars

- Shared row bars: short 2×14px status tick, 5px gap, then full-height 3px topic bar (admin, writing, projects).

## 2026-06-28 — Schedule picker year chip click fix

- Portaled panel clicks no longer race the window outside-click handler; year chip opens the year grid reliably.

## 2026-06-28 — Schedule picker month/year grids

- Header chips open 4×3 month and year grids; year view pages by 12 with ‹ › navigation.

## 2026-06-28 — Schedule picker size and placement

- Calendar panel fixed at 248px, centered under the trigger with viewport clamping; tighter cell padding and controls.

## 2026-06-28 — Custom schedule calendar panel

- `ScheduleDateTimeInput` opens a site-styled calendar + time panel (portal, mono/surface tokens) instead of native browser date/time popups or split fields.

## 2026-06-28 — Schedule date/time picker component

- Replaced native `datetime-local` with split date + time fields (`ScheduleDateTimeInput`) using `.mf-input` / `.fg-input` — matches kind/status row pattern and site form tokens.

## 2026-06-28 — Datetime picker design-system styling

- `datetime-local` inputs in editor meta + publish modal use mono/surface tokens, theme-aware `color-scheme`, and webkit edit-field styling; modal fields use full `.fg-input` (was width-only) per ui-ux mockup.

## 2026-06-28 — Admin notification WebSocket push

- `NotificationHub` (tokio broadcast) emits `new` and `refresh` events on insert and mark-read; scheduler and REST handlers wired through shared `AppState`.
- `GET /api/admin/notifications/ws?token=JWT` streams hub events to logged-in admins.
- Polybar bell connects over WebSocket with exponential reconnect; polls every 2 min only when the socket is down.

## 2026-06-28 — Polybar collapsed rail slimming

- Scoped expanded-tray clock column layout to `.nav-tray-widget.nav-tray-clock` so the collapsed rail cell no longer inherits min-width, padding, or vertical stack — rail pill stays a single ~26px row.
- Expanded tray clock uses two rows (time + `date · tz` meta line) instead of three stacked lines; rail compact clock stays single-line with explicit `line-height: 1`.

## 2026-06-28 — Polybar clock spacing

- Expanded tray clock stacks time, date, and timezone as three sibling lines with larger gaps and min-width so the block doesn’t crush together.

## 2026-06-28 — Admin notifications + scheduled publish worker

- `notifications` table and JWT API (`GET /api/admin/notifications`, mark read / mark all read).
- Background worker publishes drafts when `metadata.scheduled_for` is due and inserts a `scheduled_published` notification linking to the live doc.
- Polybar **◔** bell (logged-in admin) opens a dropdown panel with unread badge; configurable in Admin → Polybar.

## 2026-06-28 — Reading measure width + title wrap

- Narrow/wide/focus measures use px caps (720px / 860px) instead of `ch` — `ch` underruns for large titles. Flex column children get `min-width: 0` so titles wrap instead of overflowing the column.

## 2026-06-28 — Reading column alignment, measure, focus mode

- Narrow measure widened to 65ch (was 58ch); focus mode on default width uses 68ch. One flex-centered column aligns title, meta, and prose; section `#` anchors no longer indent headings.
- Focus mode hides article/about/now/uses sidebars and single-columns the layout so the reading stack centers without the TOC rail.

## 2026-06-28 — Narrow/wide reading measure centering

- `--read-measure` centers title, meta, cover, prose, related, prev/next, and comments in article layouts — not just `.prose` left-aligned in a wide column.

## 2026-06-28 — Editor list / checklist spacing

- ProseMirror `ul`/`ol` regain left indent after global reset (bullets no longer sit in/over content padding); diag/publish check rows wrap long text.

## 2026-06-28 — Editor cancel, tabs, code highlighting

- Editor status bar adds Cancel (discards unsaved with confirm, returns to `/admin`); tab links no longer underline filenames; tab bar and in-block horizontal scrollbars hidden where redundant.
- Code fences use lowlight syntax highlighting in edit mode; toolbar shows language + optional filename when a block is focused.

## 2026-06-28 — Nav clock + article tag rail spacing

- Polybar clock stacks time, date, and timezone vertically with clearer gaps; article sidebar tag chips sit further below the "Tags" label.

## 2026-06-28 — Polybar clock hydration fix

- `PolybarClock` defers live time/date until client mount (static placeholder on SSR); fixed `en-GB` locale avoids Node vs browser date string mismatch.

## 2026-06-28 — Code fence line number alignment

- Removed legacy `.code .hl { display: block }` rule that broke grid/flex on `.code-line.hl` (highlighted lines had misaligned gutters).
- Code lines use flex gutter (`.ln` + `.code-txt`) matching mockup; empty lines render `&nbsp;` so row height stays consistent. Run `just seed-refresh`.

## 2026-06-28 — Code fence copy attribute fix

- Code blocks: flex line gutter (`.ln` + `.code-txt`), dynamic width for line numbers, trimmed trailing newline — fixes misaligned line numbers. Run `just seed-refresh`.

## 2026-06-28 — Articles/projects pagination + code block UI

- Articles pager now shows at 10/page (15 seed posts → 2 pages); projects at 2/page with `?page=` URL sync and sticky footer bar.
- Code fence highlights apply to `.code-line.hl` (no broken wrapper); theme boot via `next/script` `beforeInteractive` (fixes layout dev error).
- Run `just seed-refresh` after pulling renderer change to re-render stored HTML.

## 2026-06-28 — Admin content layout gutters

- `/admin` content table back in padded `shell` layout (was `panel-fullbleed`, flush to viewport edge); settings/editor shells unchanged.

## 2026-06-28 — Seed articles expanded

- Added 11 blog seed posts (distributed, systems, infosec, rust) — 15 total; run `just seed-refresh` to upsert into an existing DB.

## 2026-06-28 — About sidebar, admin toolbar, layout script

- `/about` sidebar shows profile rail plus “On this page” TOC (h2/h3 from CMS HTML) with scroll-spy; `extractPanelSections` reads Comrak anchor ids; replaced `AboutShell` with `AboutDocPage`.
- Admin content header uses `.admin-toolbar` so search and Settings/New/Logout wrap cleanly; admin routes drop the public footer (panel shell).
- Theme boot script moved to a native `<script>` in `<head>` to fix Next.js “script tag while rendering” dev warning.

## 2026-06-28 — Project row spacing

- `/projects`, home selected projects, and `/now` roadmap/reading rows use `--grid-gap` (10px) between stacked panel rows; roadmap items are bordered cards instead of a flush border list.

## 2026-06-28 — /now roadmap progress

- Added `:::now-progress` directive (roadmap bars + optional `# title` label) and aligned `/now` seed copy with the UI mockup — status cards, four-project progress, Learning/Reading/Fitness/Not doing sections. Run `just seed-refresh` to update an existing DB.

## 2026-06-28 — UI mockup sync

- Updated `docs/mockups/ui-ux-mockup.html` to match shipped app: WYSIWYG editor, unified `/admin` (bulk bar, seed-aligned stats/tags, pagination), `/blog` with four seed posts, publish modal metadata checks, `/blog/[slug]` URLs, Cmd-K tags group, JWT login hint.

## 2026-06-28 — Seed metadata topics

- All seed posts and projects now set `metadata.topic` (rust, infosec, systems, distributed) alongside tags — run `just seed-refresh` to update an existing DB.

## 2026-06-28 — List pagination

- Shared `Pagination` component + `lib/pagination` helpers.
- Admin content table (20/page, `?page=`), writing index (15/page), projects list (10/page). Pager hidden when a list fits one page.
- Admin table rows: 3px topic/portfolio accent bar (same derivation as writing index: topic or first tag).

## 2026-06-28 — Admin table polish

- Topic column uses explicit `metadata.topic` (tags stay in title row); scheduled dates use blue styling.
- Slug moved out of tag pills; static portfolio rows show a `static` badge, `view` only, no bulk select/delete.

## 2026-06-28 — Admin content filters

- Removed duplicate status/kind chip row; stat cards remain the primary filters.
- Tag filter chips (and clickable row tags) derive from `metadata.tags` on loaded documents only.

## 2026-06-28 — Frontend lib tests + onboarding comments

- Vitest coverage for `adminDocs`, `editor/formState`, and `editorDiagnostics` (scheduling contract, dirty tracking, link/heading checks).
- Module-level comments on non-obvious editor/admin contracts; `just check` runs frontend tests.

## 2026-06-28 — Frontend refactor (S-tier maintainability)

- Split `EditorForm` into `editor/*` modules; moved form state, diagnostics, reading stats, admin helpers, and auth/admin API into focused `lib/` files.
- Unified scheduling via `metadata.scheduled_for`; full `isEditorDirty`; single `useComments` provider (no double fetch).
- Shared `EditorCheckRow`, `TOPIC_KEYS`, indexed Cmd-K sections, curated publish checklist.

## 2026-06-28 — Mockup gap fill (keep existing overrides)

- **Publish modal**: Pre-publish checklist, Now vs Schedule (stores `metadata.scheduled_for` as draft), canonical URL, jump-to-editor on warnings — TipTap/WYSIWYG unchanged.
- **Editor diag/outline**: Empty-heading checks, internal link resolution, code fence tags, jump-to-heading, directives/blocks in outline, file-tree collapse, line count in status bar.
- **Admin list**: Search bar, topic/date/tag columns, topic filter chips, scheduled stat (from `scheduled_for` metadata) — unified `/admin` + bulk select kept.
- **⌘K**: Tags result group → `/blog?tag=…`.
- **Post comments**: Mockup `art-comments` styling; comment count in meta row via `CommentMeta`.
- **Login**: Session hint matches JWT-in-localStorage (not cookie).
- **API**: `AdminItem` includes `published_at` + `metadata` for admin table.

## 2026-06-28 — Selection controls match mockup

- Replaced native checkboxes/toggles with design-system **`UiCheckbox`** (admin bulk select, editor featured) and **`UiPillToggle`** on/off pills (polybar settings); settings fields use **`mf-input`** styling.

## 2026-06-28 — Reader + admin polish bundle

- **Reader**: Heading `#` copy links, image lightbox, `#L12` code line flash, related posts + series prev/next (API), Mermaid/`:::math` directives + client KaTeX, reading width prefs, focus mode, print stylesheet, view transitions.
- **⌘K**: Recent docs, copy URL, focus mode, admin link, blog topic filters, `?` shortcuts overlay.
- **Polybar**: Status line widget, timezone clock, pomodoro notifications, presets (Minimal/Writer/Demo).
- **Admin/editor**: Bulk publish/delete, duplicate doc API, local autosave recovery, live slug URL, scheduled status option, editor ⌘S / ⌘⇧P / ⌘⇧L.
- **Settings**: Status line + timezone + reading width; theme JSON import/export; per-page override modal.
- **SEO**: Open Graph / Twitter metadata on blog posts.

## 2026-06-28 — Admin settings hub + unified sidebar

- **`/admin/settings`**: Settings index (Theme, Polybar cards; Analytics placeholder) matching mockup site nav.
- **`AdminSettingsNav` / `AdminSettingsShell`**: Shared left rail for all settings pages — full content links, session footer, panel-rail width; settings routes use `panel-fullbleed` like other sidebar pages.
- **Admin header**: Single ⚙ Settings link replaces separate Theme/Polybar buttons.

## 2026-06-28 — Polybar search icon in pill

- **`PolybarSearch`**: ⌕ only (circular, no ⌘K label) inside the unified polybar pill with other widgets; respects admin order.

## 2026-06-28 — Search in polybar

- **`PolybarSearch`**: Command palette trigger is a polybar widget (enable/rail toggle in admin); removed standalone nav ⌘K and `searchInNav` setting.

## 2026-06-28 — Polybar collapsed rail

- **Nav polybar**: Enabled widgets default to compact controls in the collapsed nav rail (`showCollapsed` per widget in admin); expanded tray still shows full widgets. Timers share state via `PolybarProviders`.

## 2026-06-28 — Polybar tray polish (overflow, scroll, toggle)

- **Nav polybar**: Expanded tray floats over the nav (no row spill); touch/trackpad scroll when widgets overflow with **hidden** scrollbar. Toggle always shows **‹** and stays above the tray when open.

## 2026-06-28 — Polybar UI consistency (mockup alignment)

- **Polybar widgets**: Shared `ft-btn` / `meta-pill` controls; light/dark shows ◑/◐ + label; removed other tray uppercase labels. Nav ⌘K/search match mockup `.kbd`; tray uses mockup surface/border tokens.

## 2026-06-28 — Admin-controlled polybar widgets

- **`/admin/settings/polybar`**: Toggle and reorder nav tray widgets (clock, light/dark preview, theme swatches, pomodoro, countdown); optional ⌕ search button in nav instead of plain ⌘K. Settings in `localStorage` (`polybarSettings`); `NavPolybar` + `Nav` react via `polybar-config-updated`.

## 2026-06-28 — Nav polybar utility tray (clock + theme)

- **`NavPolybar`**: Modular expandable tray — `PolybarClock` (live time/date) + `PolybarThemePreview` (non-persisting theme/accent). Toggle shows compact clock + ◑ when collapsed; add widgets as cells in `nav-tray-inner`.

## 2026-06-28 — Nav polybar theme preview tray

- **`NavThemeTray`**: Expandable ‹/› polybar on the nav (public pages) — theme presets, accent swatches, custom color, ⟲ restore saved. Preview only (`previewTheme` / `previewAccent`); persists via `/admin/settings/theme` only.

## 2026-06-28 — Admin filters, preview parity, themed scrollbars

- **Admin dashboard**: Stat cards (published, drafts, projects, pages) now filter the table; filter chips use proper buttons with active/hover states. URL params `?kind=` / `?status=` pre-select filters.
- **Editor preview**: Split preview calls `POST /api/admin/preview` (same comrak+syntect+directives pipeline as publish) instead of client `marked` — callouts, code highlighting, and directive blocks match production. Topic accent applied via `data-topic`.
- **Scrollbars**: Global theme-aware thin scrollbars (muted thumb, accent on hover) across editor, panels, cmd-k, and main content.

## 2026-06-28 — Admin publish, theme save, directive delete fixes

- **Publish**: Editor "Publish" now forces `status: published` (was saving whatever the meta dropdown showed, often draft). Save flushes latest TipTap markdown; API returns `{ slug }` for new docs.
- **Theme**: Admin theme preview no longer writes localStorage until Save; Discard restores last saved snapshot. Projects page default override no longer hardcodes midnight — inherits site theme.
- **Editor**: Callout/aside blocks get a Remove control; atom directives can be deleted in edit mode.

## 2026-06-28 — Roadmap redesign + dev seed on startup

- **`docs/ROADMAP.md`**: Rewritten for ADR-013 stack (Next.js + Rust API); §2 shipped inventory; §9 post-MVP phases with ✅/⬜ per feature; trimmed stale Leptos/maud references in §1–§9.
- **`docs/BUILD-STATE.md`**, **`docs/INDEX.md`**: Updated run instructions (`just dev`) and current position.
- **`just dev`**: Now runs `seed` after migrate so new page docs (`home`, `uses`, `now`) appear without a manual step.

## 2026-06-28 — Landing page CMS (`pages/home`)

- **Home (`/`)**: Hero copy, meta pills, and section labels editable in admin; featured article/project grids still pull `featured: true` items from the API via `:::featured-articles` / `:::featured-projects` slots.
- **Seed**: `pages/home` document — run `just seed-refresh` to populate.

## 2026-06-28 — `/uses` and `/now` CMS-backed pages

- **Backend directives**: `uses-section`, `now-status`, `now-chips`, `now-reading`, `portfolio-projects` for panel page markdown.
- **Seed**: `pages/uses` and `pages/now` documents; run `just seed-refresh` to populate.
- **`PanelDocPage` / `NowDocPage`**: TOC scroll-spy, Edit FAB, CMS body; `/now` still injects live portfolio cards at `:::portfolio-projects`.

## 2026-06-28 — Admin: pages in editor + case study guard

- **Editor file tree**: `pages/` folder (e.g. about) alongside posts and projects; portfolio case-study slugs hidden from project tree (static React pages).
- **Admin dashboard**: `pages` filter + stat card; case-study rows show “static case study” instead of edit; preview/view links respect doc kind.

## 2026-06-28 — Nav label: Writing → Articles

- **Nav, blog index sidebar, about link, theme admin preview, home featured section, post prev link**: User-facing blog section renamed to **Articles** (route stays `/blog`; internal theme key `writing` unchanged).

## 2026-06-28 — Reading progress scope

- **`/about`**: Removed reading progress bar (reference page, not long-form article).
- **Portfolio case studies** (`/projects/notiq`, `/projects/genuine-dev`, `/projects/db-labs`): Added via `PortfolioPageShell`. CMS project pages via `DocArticle` already had it.

## 2026-06-28 — Panel scroll-spy for sidebar TOC

- **`DocInteractive` / `useScrollSpy`**: IntersectionObserver now uses the panel scroll column (`[data-scroll-root]`) instead of the viewport; TOC hash clicks scroll inside that column.
- **`/now` and `/uses`**: Sidebar highlight follows scroll again; section links scroll the body panel.

## 2026-06-28 — Reading progress bar visibility

- **`ReadingProgress`**: Portaled to `document.body` so `panel-fullbleed { overflow: hidden }` no longer clips the fixed bar; scroll tracking prefers `[data-scroll-root]` and the largest scroll column (not the sidebar rail).

## 2026-06-28 — About page hydration + theme boot script

- **`AboutShell`**: Stopped splitting timeline HTML in React (regex matched the first nested `</div>`, corrupting server markup vs client tree). Timeline section label now comes from the backend `:::timeline` renderer.
- **`layout.tsx`**: Theme boot moved to `next/script` with `beforeInteractive` — fixes React 19 “script tag while rendering” warning.
- **Re-seed**: Run `just seed-refresh` so stored about-page HTML picks up the renderer change.

## 2026-06-28 — Frontend and backend dependency refresh

- **Next.js 16** (`^16.2.9`), React 19.2, ESLint 9 flat config (`eslint.config.mjs`), TypeScript 5.9, TanStack Query 5.101, Sass 1.101 — frontend stack brought current without jumping to ESLint 10 / TS 6 majors.
- **Removed `experimental.devtoolSegmentExplorer`**: Option dropped in Next 16; stale `.next` cache still cleared via `npm run clean`.
- **Editor toolbar**: Image upload uses a `<label>` file picker (no ref click) for React 19 `react-hooks/refs` lint compatibility.
- **Backend `Cargo.lock`**: Already at latest within semver ranges (`axum` 0.8.9, `tokio` 1.52, `sqlx` 0.8.6, `comrak` 0.52, `syntect` 5.3).

## 2026-06-28 — Next.js stability and lint setup

- **`experimental.devtoolSegmentExplorer: false`**: Prevents dev-only SegmentViewNode / client manifest errors after HMR (500s on `/about` etc.) — superseded by Next 16 upgrade (option removed).
- **`npm run clean` / `just frontend-clean`**: Clears stale `.next` cache when webpack module errors appear in dev.
- **ESLint**: Migrated to flat config + `eslint-config-next@16`; `npm run lint` runs `eslint .` directly.
- **`ProjectCard`**: Fixed invalid nested `<a>` tags (card stretch link + external links as siblings).
- **Fonts**: Kept Google Fonts `<link>` in layout (build env cannot reach fonts.googleapis.com for `next/font` fetch).

## 2026-06-28 — Unified panel sidebar rail width

- **`--panel-rail` / `--panel-rail-pad`**: Writing, posts, projects, now, and uses sidebars now match the about page rail (`240–280px`, `24px 20px` padding) instead of the old `180–200px` narrow rails.
- **Panel rail typography**: Shared `--panel-rail-*` tokens bump sidebar labels, links, and section headers ~1px so text scales with the wider rail.

## 2026-06-28 — Frontend/backend maintainability pass

- **`lib/projects.ts`**: Single source for portfolio slugs, routes, accents, status, and rainbow divider colors; legacy re-exports kept in `projectLinks` / `projectStatus`.
- **`lib/metadata.ts`**: Typed metadata accessors replace repeated casts across list pages.
- **`ProjectCard` + `components/portfolio/*`**: Shared card and case-study blocks dedupe `/projects`, `/now`, and three portfolio pages.
- **`NowPage`**: Fetches projects from API instead of hardcoded status/color duplicates.
- **`content.rs`**: `content_repo` / `published_doc` helpers remove repeated repository wiring.

## 2026-06-28 — Portfolio UI consistency pass

- **db-labs**: Removed status badges, hero Status pill, and ✅/🔄 icons from coverage table — learning project, not a ship checklist.
- **Case studies**: Aligned hero meta pills (no Status on portfolio pages) and `divider5` spacing (32px) across NotiQ, genuine.dev, db-labs.
- **Projects index / home**: Per-slug accent bars (`notiq` / `genuine-dev` / `db-labs`); status badges only when seed metadata sets `status`.

## 2026-06-28 — `just seed-refresh` upserts existing seed slugs

- **`seed_refresh`**: `just seed` still skips existing rows; `just seed-refresh` re-renders and upserts all seed documents (preserves ids + published_at).

## 2026-06-28 — db-labs framed as portfolio project

- **`/now`**: Replaced roadmap progress bars with portfolio project cards (NotiQ, genuine.dev, db-labs). db-labs is current build focus.
- **`/projects/db-labs`**: Case study reframed — BusTub build phases (P0–P4) instead of CMU curriculum roadmap; portfolio-style hero and signals.

## 2026-06-28 — Rename genuine-folio → genuine.dev

- **Rust crate** `genuine-dev` (was `genuine-folio`); `just dev` / Dockerfile / prod image names updated.
- **Frontend package** `genuine-dev-frontend`; `/now` and docs use genuine.dev branding.
- **Legacy** `/projects/genuine-folio` still redirects to `/projects/genuine-dev`.

## 2026-06-28 — db-labs portfolio case study

- **`/projects/db-labs`**: Third rich project page — CMU 15-445 disk-oriented architecture, engine components, five-phase roadmap accordions, engineering tabs, milestones, page layout diagram, and signal list. Content sourced from `~/projects/db-labs/ROADMAP.md`.
- **Seed + routing**: `db-labs` project in seed (featured, GitHub link); `projectLinks`, `[slug]` redirect, and Cmd-K use portfolio route.

## 2026-06-28 — Portfolio case studies: typography + rich genuine.dev page

- **Portfolio CSS**: Tighter measure (1000px shell), smaller hero/title/lead/pills — NotiQ and case-study pages no longer read oversized vs mockup.
- **`/projects/genuine-dev`**: Expanded to match NotiQ depth — architecture SVG, 8 service cards, comm matrix, 5 phase accordions with decision grids, engineering tabs + concept grid, platform coverage, schema ERD, stack grid, and signal list.

## 2026-06-28 — Typewriter `genuine.dev` wordmark

- **`TypewriterBrand`**: Nav + login logo types out `genuine.dev` with a blinking shell cursor, then hides the cursor after completion; runs once per browser session; respects `prefers-reduced-motion`.

## 2026-06-28 — Reading progress tracks panel scroll containers

- **`ReadingProgress`**: Listens to the element that actually scrolls (e.g. `.article-col` on post pages), not just `window`, so the top accent bar fills as you read.

## 2026-06-28 — Per-page theme overrides wired up

- **`lib/theme.ts`**: Central theme storage, route matching, and boot script for site theme + per-page overrides (localStorage). Defaults: Projects → Midnight/#7c8cff; post pages → per-topic accent.
- **`ThemeRoute` + boot script**: Applies the correct theme/accent on load and client navigation; admin routes stay on the editor's site theme.
- **`PostTopicAccent`**: Sets `[data-topic]` on post pages when the posts override uses per-topic mode.
- **Theme settings UI**: Customize/reset/save now persist page overrides; customize captures the current preset + accent (posts → per-topic).

## 2026-06-28 — Site-wide responsive layout

- **Auto-fit grids**: Card grids (`feat-grid`, `service-grid`, `decision-grid`, etc.) use `repeat(auto-fit, minmax(...))` so columns shrink naturally with viewport width — removed fixed 3/2/1 breakpoint overrides that fought auto-fit.
- **Mobile pass (≤760px)**: Nav/footer subscribe stack; page headers and admin table scroll; panel pages (writing, post, projects, now, uses) collapse side rails; uses rows, home project rows, and prev/next nav stack vertically; tighter gutters via CSS vars.
- **Portfolio pages**: Shared `portfolio-hero`, `portfolio-title`, `portfolio-meta` classes; admin post table wrapped in `.table-scroll`.

## 2026-06-28 — Four-column card grids on full-width layout

- **Home + portfolio grids**: Desktop card grids (`feat-grid`, `service-grid`, `decision-grid`, `concept-grid`, `coverage-grid`, `stack-grid`, `card-grid`) use 4 columns instead of 3/auto-fill so cards don’t stretch on wide viewports; responsive fallbacks at 1200px (3), 1024px (2), 760px (1).
- **Home featured grid**: `auto-fit` columns (up to 4 on wide screens, 3 when only three are featured); no backfill from non-featured posts.

## 2026-06-28 — Layout matches mockup (edge-to-edge panels)

- **Panel pages**: Removed `--shell-inset` wrapper — `/blog`, `/projects`, `/about`, `/now`, `/uses` fill the viewport edge-to-edge with fixed sidebar rails (`200px` writing, `180px` post/projects/now/uses) per `ui-ux-mockup.html`.
- **Nav / home / footer**: Dropped centered `1280px` cap; nav uses mockup `22px` horizontal padding, home/footer use `28px` gutters.
- **Projects filter**: Reverted to mockup flat sidebar (`padding: 16px 12px`, header divider) instead of pinned scroll wrapper.

## 2026-06-28 — Sidebar UI mockup parity

- **Writing filter**: Topic dots use `t-*` CSS classes; “all” active only when no topic/tag filter; `.fc-title` alias matches mockup header class.
- **Projects filter**: “all” clears stack and status filters.

## 2026-06-28 — Post article column uses full panel width

- **`post-shell`**: Two-column grid (`180px 1fr`) matching the mockup — article body fills the panel instead of capping at `--read-w` with a dead third column. `--read-w` still applies to solo/no-TOC layouts.

## 2026-06-28 — Shell gutter regression fix

- **`.page` padding**: Switched to `padding-block` only so the vertical rhythm rule no longer zeroes out `.shell` horizontal gutters (home/admin/portfolio/404 were flush to the shell edge).
- **`.shell` width**: Added `width: 100%` so flex layout doesn’t shrink `main` to narrow portfolio content width.
- **Admin / 404**: Removed extra horizontal padding on `.admin-page` and `.e404-shell`.
- **NotiQ portfolio**: Dropped inline `maxWidth: 1000px` wrapper so case study uses full shell width like `genuine-dev`.

## 2026-06-28 — Hybrid panel margins + edit FAB fix

- **Layout**: Panel routes use `.panel-fullbleed` — full viewport height with `--shell-inset` horizontal padding so sidebars align with home/nav content; admin editor stays true edge-to-edge.
- **Edit FAB**: Moved outside `post-shell` grid (was clipped as an extra grid cell); SVG pencil icon replaces `✎` for reliable rendering; FAB `right` tracks shell inset.

## 2026-06-28 — Blog panel fills viewport

- **Layout (`globals.scss`)**: `body` flex column + `editor-fullbleed` flex stretch so `/blog` (and other panel pages) fill the viewport below the nav; grid shells use `grid-template-rows: minmax(0, 1fr)`; mobile keeps `min-height: calc(100dvh - var(--nav-h))` so short lists don't leave a gap.

## 2026-06-28 — About layout, editor parity, projects portfolio, responsive gutters

- **About (`AboutShell.tsx`)**: Two-column mockup layout — avatar, /now · /uses links, skills chips, timeline block, bio prose. Replaces bare `DocArticle` solo layout.
- **Editor**: Multi-tab bar (sessionStorage) with close buttons; file-tree **M** (modified) and **N** (new) badges; toolbar matches mockup (`::aside`, `::callout`, split + **Save draft** in toolbar-right); status bar adds split toggle + Save draft + Publish.
- **Projects**: Whole card links to case study; `projectCaseStudyHref()` routes NotiQ → `/projects/notiq`, genuine.dev → `/projects/genuine-dev`. New rich portfolio page at `/projects/genuine-dev` (architecture diagram, service cards, build phases, design signals). Seed slug `genuine-folio` → `genuine-dev`.
- **Responsive**: Mobile gutters 20px on `.shell`, `.nav-inner`, footer; about grid stacks; hero uncapped on small screens.
- **⌘K badge**: Larger padding/font (11px).

## 2026-06-28 — Reading progress bar on articles

- **`ReadingProgress` (`components/ReadingProgress.tsx`)**: Fixed 3px bar at the top of the viewport; fills left→right with `--acc` as the reader scrolls through the article body. Wired into `DocArticle` for blog posts and project/about long-form pages.

## 2026-06-28 — Layout system reset, UX fixes, undo/redo

- **Width tokens (`globals.scss`)**: `--shell-w` back to **1280px** (practical center for a blog; change one line to widen the whole site), `--gutter: 28px` (consistent, not clever), `--read-w: 720px`. Simpler to reason about than the previous `1700px + clamp()` combo.
- **Nav (`components/Nav.tsx`)**: "Writing" active pill is now only set on `/blog/*`, never on `/` (home). Removed ThemePicker from nav entirely — it lives in the admin theme settings page only. The `⌘K` badge is now a `<button>` that dispatches `open-cmdk`; also updated `.kbd` CSS.
- **CommandPalette**: Listens for `open-cmdk` custom event so clicking the nav badge opens the palette.
- **Projects page full-bleed (`AppChrome.tsx`)**: `/projects` added to the panel-page group so its sidebar fills the full viewport height (same pattern as `/blog`).
- **Projects sidebar height (`globals.scss`)**: `.projects-shell` → `height: 100%; overflow: hidden`; `.proj-filter` → `overflow-y: auto; display: flex; flex-direction: column`; `.projects-body` → `overflow-y: auto`. Matches writing-index pattern.
- **Editor toolbar (`editor/Toolbar.tsx`, `globals.scss`)**: Added **undo** (↩) and **redo** (↪) buttons at the start of the toolbar. Removed `position: sticky` from `.tb` — it was meaningless inside an `overflow: hidden` flex column and caused stacking issues. Removed duplicate `.tb-btn` / `.tb-sep` rules.
- **Mobile (`globals.scss`)**: `.projects-shell` resets to `height: auto; overflow: visible` on mobile; `.projects-body` also resets.

## 2026-06-28 — Hybrid width: wide app frame, protected reading measure

- **Width tokens (`globals.scss`)**: `--shell-w` 1080 → **1700px**, added `--read-w: 760px` (reading measure) and `--gutter: clamp(20px, 3.5vw, 48px)` (viewport-scaled side padding). The app frame now fills the screen on typical laptop/desktop sizes; reading content is capped separately.
- **App frame fills the screen**: `.shell`, `.nav-inner`, `.footer-inner`, `.footer-news` use the wide width + `--gutter`, so chrome, list/index/grid pages (writing, projects, now, uses) and admin surfaces span the viewport with aligned edges.
- **Reading stays readable**: `.article-solo` (about / no-TOC) capped at `--read-w`; post detail `.post-shell` → `180px minmax(0, var(--read-w)) 1fr` (TOC aligns left with the nav, article body bounded to ~760px, trailing space keeps alignment); `.now-body` / `.uses-body` capped at `--read-w + 120px` so their prose doesn't run edge-to-edge.
- **Rationale**: app/tool surfaces benefit from width; long-form text does not (line length > ~75ch hurts readability). The split honours both.

## 2026-06-28 — Editor full-bleed, responsive tiers, reactive nav

- **Chrome routing (`components/AppChrome.tsx`, new + `app/layout.tsx`)**: Root layout no longer forces `.shell .page` (max-width 1080px + padding) on every route. `AppChrome` now picks chrome by path: the editor (`/admin/new`, `/admin/edit/*`) renders **full-bleed** (fills viewport, no footer), the login screen renders **full-height centered** (no footer), everything else keeps the centered shell + footer. Fixes the squished/clipped editor and the off-center login card.
- **Editor sizing (`globals.scss`)**: Added `--nav-h: 57px`; `.editor-fullbleed` = `calc(100dvh - var(--nav-h))` and `.editor-shell` fills it (`height: 100%`), so the file tree + meta sidebar now run the full height of the screen.
- **Responsive tiers (`globals.scss`)**: New `≤1024px` tablet breakpoint (hides editor file tree, keeps editor + meta sidebar; 3-col theme grid) and reworked `≤760px` mobile (editor stacks: write surface → meta sidebar, split preview goes vertical, panels scroll with the page instead of being hidden).
- **Preview (`EditorForm.tsx`)**: Split-preview pane now renders with the published `.prose` styling (was a non-existent `doc-body` class) so the preview matches the live post.
- **Reactive admin pill (`components/Nav.tsx`, `lib/auth.ts`)**: Nav re-checks the token on every route change and on `auth-change` (same tab) / `storage` (cross-tab) events; `setToken`/`clearToken` dispatch `auth-change`. The **Admin ✦** pill now appears immediately after login without a hard refresh.
- **Login redirect (`app/admin/login/page.tsx`)**: Uses `router.replace("/admin")` and holds the button in its loading state through the redirect (no flash back to "Enter →"); back button no longer returns to the login form.

## 2026-06-28 — New mockup pages + NotiQ portfolio sections

- **CSS (`globals.scss`)**: Added all CSS from `notiq_portfolio.html` (`.svc-card`, `.phase`, `.decision-grid`, `.comm-table`, `.concept-grid`, `.coverage-grid`, `.stack-grid`, `.signal-list`, `.notiq-tab`, `.notiq-panel`) and new mockup pages (`.login-shell`/`.lc-*`, `.e404-*`/`.ell-*`, `.now-*`/`.npi-*`/`.nr-*`/`.nsc-*`, `.uses-*`/`.ui-*`, upgraded `.cmdk-*`/`.ci-*` with topic dots and footer).
- **404 page (`app/not-found.tsx`)** (new): Custom 404 with accent `4·0·4` code, suggestion links (rust/project/infosec) with colored topic bars, and inline search that opens ⌘K on click.
- **`/now` (`app/now/page.tsx`)** (new): Static page — two-column TOC + body layout, status cards (current project/job hunt timeline), roadmap progress bars (NotiQ 100%, genuine-folio 70%, etc.), learning chips (bug bounty/DB internals/Hindi/guitar), reading list with spine-color bars.
- **`/uses` (`app/uses/page.tsx`)** (new): Static page — two-column TOC + body layout, sections (Languages/Editor/Terminal/Stack/Hardware/Security) with colored h2 bars and item rows (name/desc/frequency tag).
- **Login (`app/admin/login/page.tsx`)**: Redesigned with centered `lc-*` card — logo, "Admin access" header, passphrase-only input with show/hide toggle, session hint with green dot, attempts counter (0/5), back-to-site link. Maps passphrase → `login("admin", passphrase)`.
- **CommandPalette (`components/CommandPalette.tsx`)**: Upgraded to new design — grouped results (posts/projects/actions), topic dot color per item, `ci-icon` + `ci-body`/`ci-sub` layout, keyboard hint footer (`↑↓`/`↵`/`esc`), result count. Projects fetched once at mount for instant filtering. Static actions include toggle theme, go to /now, go to /uses.
- **NotiQ portfolio (`app/projects/notiq/page.tsx`)** (new): Full static portfolio page at `/projects/notiq` (takes precedence over `[slug]` route). Includes: header with meta pills, architecture SVG diagram, 8 service cards, comm-matrix table, 5 expandable phase accordions, 6 engineering depth tabs (micro/dist/sysdes/rust/perf/dsa), AWS infra grid, ERD SVG diagram, tech stack grid (27 crates), design decisions signal list.
- **Nav (`Nav.tsx`)**: `/now` and `/uses` paths now mark the "About" pill as active.

## 2026-06-28 — Out-of-scope items: editor shell, theme settings, prev/next nav

- **Backend (`content.rs`, `repo.rs`)**: Added `get_adjacent_posts()` to fetch prev/next published post by date. `PostDetail` response now includes `prev: {slug, title}` and `next: {slug, title}` for navigation between posts.
- **Frontend (`lib/api.ts`)**: Added `PostNavItem` type; `PostDetail` extended with `prev`/`next`.
- **Post detail (`DocArticle.tsx`)**: Prev/next nav at bottom of article now uses real adjacent posts from API (falls back to "Back to writing" when no prev, omits next link when at end of list).
- **Admin editor (`EditorForm.tsx`)**: Full 3-panel shell layout per mockup — left file tree (220px, fetches admin list, grouped by kind, filter input, current file highlighted), center editor (tab bar with unsaved indicator, title input, TipTap WYSIWYG, status bar with word count/read time/save button), right tabbed sidebar (Meta: all form fields including slug/summary/kind/status/topic picker/tags/series/cover; Outline: heading hierarchy from markdown; Diagnostics: live checks for missing fields, word count, topic accent info).
- **Theme settings (`app/admin/settings/theme/page.tsx`)** (new): Interactive `/admin/settings/theme` page — admin left nav (content/site sections), 5 preset theme cards with miniature previews (Dark/Light/Midnight/Sepia/Matrix), 8 accent colour swatches + custom colour picker, live preview panel that re-renders on every selection, per-page override table, save bar that persists to localStorage and applies via `__setTheme`/`__setAccent`. Link added to admin dashboard.
- **SCSS (`globals.scss`)**: Added all editor-shell, file-tree, tab-bar, toolbar, sidebar, outline, diagnostics, publish-modal, and theme-settings CSS classes. Also added `art-prevnext`/`art-pn` styles for the post prev/next nav.

## 2026-06-28 — Full UI/UX parity with `docs/mockups/ui-ux-mockup.html`

- **SCSS (`globals.scss`)**: Ported all CSS classes from the mockup — topic-bar colours (`.t-rust`, `.t-infosec`, etc.), home feat-card grid, home-proj-row, writing-index two-column shell, post-shell/toc-col/art-* for post detail, projects-shell/project-card, admin stat cards/status-badge/post-table. Also added missing theme bg variables (`--purple-bg`, `--warn-bg`, `--green-bg`, `--warn-border`, etc.) to `@mixin theme-vars`.
- **`lib/topic.ts`** (new): `deriveTopic()` + `topicColor()` + `topicCssClass()` helpers — maps topic strings to the per-topic accent colours used by colored bars and tags.
- **Nav (`Nav.tsx`)**: Logo changed to `genuine.dev` (`.` accent); added `⌘K` kbd hint; admin pill (`.npill.admin`) shown when a JWT token exists.
- **Home (`app/page.tsx`)**: Featured writing uses `feat-card` grid with colored top bar, topic tag, summary, date/min meta. Selected projects use `home-proj-row` with colored left bar, name, description, tech chips, "case study →" link.
- **Writing index** (`app/blog/page.tsx` → new `WritingIndex.tsx`): Full two-column `wri-shell` layout — sticky filter sidebar (topic + tag filters with colored dots + counts, newest/oldest sort) | post list with year dividers, 3px topic-colored left bar per row, summary, read time, "new" badge for posts < 14 days old.
- **Projects** (`app/projects/page.tsx` → new `ProjectsShell.tsx`): Two-column `projects-shell` — filter sidebar (stack + status filters) | `project-card` rows with colored left bar, complete/wip badge, description, chip stack, links.
- **Post detail (`DocArticle.tsx`)**: Switched to `post-shell` (180px TOC col + article col). TOC column now shows heading links + divider + date/read/topic/tags key-value pairs. Article column renders `art-eyebrow`, `art-h1`, `art-meta` with `art-topic-pill` (topic colour). `DocInteractive` scroll-spy updated to target `.toc-link`.
- **Admin post list (`admin/page.tsx`)**: Stat cards row (total/published/drafts/projects counts), filter chip row (all/posts/projects/drafts/published), rich `post-table` with title+tags, `status-badge`, and ra edit/delete actions.
- **Metadata**: Layout title updated to `genuine.dev`.

## 2026-06-28 — Rich seed content + directive renderer fixes

- **Seed content** (`infra/seed.rs`): 4 blog posts (a 2-part lock-free series, an
  SSRF bug-bounty walkthrough, a `SKIP LOCKED` explainer), 2 projects (the full
  **NotiQ** case study recreating `docs/notiq_portfolio.html` — 8 service cards,
  comm matrix, 5 build-narrative accordions, 5 concept-tab panels, 12 infra grid
  items, 8 design signals — plus genuine-folio), and the About page. All carry
  real metadata (featured / series / tags / tech) and staggered publish dates so
  the homepage, blog index, and project list render naturally.
- **Bugfix — nested directives never rendered:** the renderer's directive scanner
  wasn't depth-aware, so container directives (`cards`, `grid`, `signals`,
  `accordion`, `tabs`) stopped at the *first* inner `:::` — only the first child
  rendered and the rest leaked as raw text. Made `preprocess_directives` +
  `collect_blocks` depth-aware. This is why only single-level directives
  (callout/aside/timeline) had worked.
- **Bugfix — grammar made uniform:** `:::tab` was a bare marker with no closer,
  which broke depth counting and over-consumed following blocks. Tabs are now
  closed `:::tab "label" … :::` blocks (backend `render_tabs`, frontend
  `directives.ts`, seed, insert template all updated) — every directive is now a
  closed block, no special cases.
- **Bugfix — `:::matrix` rendered the table as literal `| … |` text** (comrak
  treated the wrapping `<div>` as a raw HTML block). `render_matrix` now renders
  the markdown table to HTML before wrapping.
- Tests: nested-container, matrix, and code-fence-attr render tests (15 total).

## 2026-06-28 — WYSIWYG editor, image uploads, wider layout

- **Wider layout:** the shared container is now `--shell-w: 1080px` (matches the
  design mockups; was 880px). No-TOC articles (e.g. About) use a centered 760px
  measure via `.article-solo` — fixes a latent bug where they were squished into
  the 200px TOC track.
- **WYSIWYG editor (TipTap → Markdown):** replaced the raw `<textarea>` with a
  rich editor (`components/editor/*`). StarterKit + Image + tables + an attributed
  code block (`filename=`/`highlight=` preserved through the round-trip) + a
  `Directive` node. Content stays **Markdown** so the backend render pipeline is
  unchanged. SSR-safe via `immediatelyRender: false`.
- **Directive blocks as custom nodes (ADR-014 follow-through):** a single
  `Directive` node stores raw `:::` source verbatim (lossless), parsed by a
  depth-aware markdown-it rule. Its React NodeView renders **structured forms** for
  8 families — callout, aside, timeline, cards, grid, signals, accordion, tabs —
  and a raw-source editor for matrix. Idempotent round-trip verified for all.
- **Image upload (new `StorageBackend` port):** `LocalDiskStorage` adapter +
  `POST /api/admin/upload` (JWT-guarded, magic-byte image sniff, 5MB cap) +
  `/uploads/*` static serving + a Next rewrite so paths resolve in dev. Drag/click
  upload in the editor; cover-image upload in the settings panel.
- **Post settings panel:** title, slug, summary, kind, status, **featured**,
  **series** (name + part), **tags**, **tech**, **cover image** — all persisted.
- **Bug fix:** admin `save` previously hardcoded `metadata: {}` / `cover_image:
  None`, **silently wiping** featured/series/tech and cover on every edit. Now
  round-tripped (`EditDoc`/`SaveReq` carry both). Verified end-to-end against PG.
- **UI consistency:** shared `PageHeader`, restyled admin list + login (auth card),
  and an admin-only floating **Edit** button on article pages → the editor.
- **Docs:** `StorageBackend` port added to the hexagonal diagram; ADR-016.

## 2026-06-28 — Phase 4: UI parity, directives, comments & series

- **Block directives (server-rendered):** `:::aside / callout / cards / matrix /
  accordion / grid / signals / tabs / timeline` (+ sub-directives) preprocessed in
  `infra/render.rs` into themed HTML, recreating the NotiQ component library across
  posts and projects. Unknown directives degrade to a blockquote.
- **Attributed code fences:** ```` ```lang filename="…" highlight="1,3-5" ```` now
  highlighted line-by-line with **syntect** directly (added as a direct dep) — line
  numbers (`.ln`), highlighted lines (`.hl`), filename header, and a copy button
  whose raw payload rides in `data-copy` (so line numbers aren't copied). Replaced
  the old post-hoc `wrap_code_blocks` pass.
- **Heading anchors:** comrak `header_id_prefix` enabled so the frontend can build
  an anchored, scroll-spy TOC (`DocArticle` extracts ids from comrak's inner `<a>`).
- **Comments:** migration `0004_comments.sql` (flat, unauthenticated, cascade on
  document delete) + `GET/POST /api/posts/{slug}/comments` + `Comments` client
  component. Chosen over Giscus to stay self-contained (ADR-015).
- **Series & featured:** stored in `documents.metadata` (`featured`, `series`);
  homepage featured grids + `SeriesBanner` on post detail. No schema change (ADR-014).
- **Interactivity:** `DocInteractive` client component owns copy / tabs / accordion
  toggles / scroll-spy; the renderer no longer emits inline `onclick` handlers
  (which previously double-toggled accordions and called an undefined `showTab`).
- **Frontend pages:** homepage hero pills + `.divider5` + `.pcard`/`.proj` grids;
  blog index; project cards; article layout with sticky TOC; about page.
- **Docs:** ER diagram gains `comments`; ADR-014/015 added.

## 2026-06-28 — Cleanup + polish

- **Removed dead Leptos code:** `reference/leptos-ui/` (6 files) + orphaned root
  `style/` and `public/`. The codebase is now just `backend/` (Rust API) + `frontend/`
  (Next.js) + docs/deploy config.
- **Sass tidy:** `@use "sass:map"` + `map.get`, and a `color.change` alpha helper —
  frontend build is now **warning-free**.
- **ARCHITECTURE diagrams refreshed** to the split: system context (frontend + backend
  API + Caddy), hexagonal (web adapter = axum JSON API + SPA client), and both
  request-flow sequences (React SPA → JSON API).
- **Remaining:** NotiQ rich content blocks (roadmap §11); an actual
  `docker compose -f docker-compose.prod.yml build` + VPS deploy run.

## 2026-06-28 — Backend restructure + clean code (during M7)

- **Moved Rust crate into `backend/`** (frontend in `frontend/`). Root: docs, compose,
  Caddyfile, CI, `reference/`, `scripts/`.
- **`telemetry.rs`** (tracing init, split from server). `main.rs` is now tiny
  (telemetry + run). **`server.rs` = clean bootstrap returning `Result`** (no `.expect`
  sprawl): `load_env` → config → db → migrate → seed → `build_router` → serve + shutdown.
- **Two error types:** `AppError` (domain/infra, thiserror) + new **`ApiError`**
  (`api/error.rs`) implementing `IntoResponse` (status + JSON `{error}`); `From<AppError>`
  logs and maps to `Internal`. Handlers now return `Result<_, ApiError>` and use `?` (terse).
- **API modularized:** `api/{mod,error,auth,content,admin,newsletter,feeds}` — feeds
  (health/feed/sitemap) + newsletter confirm/unsubscribe moved out of `server.rs`; full
  router assembled in `api/mod.rs`.
- Verified: fmt + clippy `-D warnings` clean, 6 tests pass, runtime smoke green.
  **Run now: `cd backend && cargo run`.**

## 2026-06-28 — M4 + M5 done: theming + admin (React stack at feature parity)

**M4 — Theming:** `ThemePicker` client component (5 preset swatches + accent color
input + reset) in the nav; layout boot script extended to `__setTheme`/`__setAccent`/
`__resetAccent` (no-flash, persisted). SCSS already had all `[data-theme]`/`[data-topic]`
blocks. Verified: swatches + accent + boot fns render.

**M5 — Admin (JWT):** `lib/auth.ts` (login → token in `localStorage`; `authed()` adds
Bearer; admin list/get/save/delete). Pages `/admin/login`, `/admin` (dashboard),
`/admin/new`, `/admin/edit/[slug]` (client components); shared `EditorForm`.
- **Verified e2e:** `/admin/login` renders; login → `POST /api/admin/docs` (204) →
  the new post appears on `/api/posts`. `next build` green (all admin routes).
- Note: token in `localStorage` (XSS tradeoff) — harden later with httpOnly refresh cookie.

**The React/Next + Rust API stack now has full parity with the old Leptos MVP:**
browse · search · theme · **write posts from the browser**. Next: M6 (newsletter UI,
Cmd-K, NotiQ blocks), M7 (deploy).

## 2026-06-28 — M3 done: full public site in React/Next (SSR from API)

- Pages: `/projects` (cards), `/projects/[slug]`, `/about` — all SSR via `getProjects`/
  `getDoc`. Shared `DocArticle` component (post/project/about reuse it).
- **Client search:** `PostSearch` (client component) + `PostRows`; `searchPosts(q)` →
  `/api/search`. Home SSR-renders the initial list, client filters live.
- Verified: `next build` green (5 routes); `/projects` lists NotiQ, `/projects/notiq`
  + `/about` render, search source returns results.
- Note: sass `map-get`/`rgba` deprecation **warnings** (non-blocking) — tidy in M7
  (`@use "sass:map"`/`map.get`).
- **Next: M4** — theming (presets + accent picker + per-topic) in React.

## 2026-06-28 — M2 done: Next.js + TS frontend scaffold (SSR from the API)

- `frontend/` — Next.js 15 (App Router) + React 19 + TypeScript. `npm install` + build OK.
- `lib/api.ts` (typed API client), `components/{Nav,Footer}.tsx`, `app/layout.tsx`
  (fonts + no-flash theme boot + toggle), `app/page.tsx` (home), `app/blog/[slug]/page.tsx`.
- `styles/globals.scss` — NotiQ tokens/theme ported (5 theme maps + 6 topic accents via
  `@each`), compiled by Next's sass.
- **Verified end-to-end:** `next build` typechecks/compiles; with backend (:3001) + `next dev`
  (:3000), the **home SSR-renders the post list fetched from the Rust API**, and
  `/blog/:slug` renders the post with syntect-highlighted HTML. (M2 also covers the
  home + post pages from M3.)
- **Next: M3** — projects, project detail, about, search pages.

## 2026-06-28 — Pivot to React/Next + Rust JSON API (ADR-013); M1 done

- **Decision:** Leptos (pre-1.0) → **Rust axum JSON API + React/Next.js/TS frontend**,
  JWT auth. Plan in `docs/REACT-MIGRATION.md`. Leptos UI preserved under
  `reference/leptos-ui/` (not compiled).
- **M1 — Backend → JSON API (done & verified):**
  - Cargo.toml de-Leptos'd (removed leptos*/wasm-bindgen/cargo-leptos/features; plain
    binary crate); added `jsonwebtoken`; dropped `tower-sessions`.
  - New `src/api/` (axum JSON): `content` (posts/projects/pages/search), `auth` (JWT
    login + `AuthUser` Bearer extractor + `/me`), `admin` (CRUD, JWT-guarded),
    `newsletter` (subscribe). `server.rs` rewritten as plain axum (`/api` nested +
    feed/sitemap/confirm/unsubscribe), CORS for dev, binds `BIND_ADDR` (default :3001).
  - Reused unchanged: `domain/`, `infra/` (repo, comrak+syntect render, argon2 auth,
    mailer, subscribers + new `notify_new_post`), config, migrations.
  - **Verified via curl:** `/api/posts`, `/api/posts/:slug` (highlighted html), JWT
    login → token, admin 401-without/200-with-token, newsletter subscribe, feed.xml.
    fmt + clippy clean; 6 tests pass.
- **Next: M2** — scaffold the Next.js + TS frontend.

## 2026-06-28 — Phase 2.7 (Newsletter) + Phase 3 (Deploy) — 🎉 MVP COMPLETE (Leptos)

**Phase 2.7 — Newsletter**
- Migration `0003_subscribers.sql`; `Mailer` port + `LogMailer` (dev: logs the email;
  swap a provider for real sending).
- `infra/subscribers.rs` (subscribe / confirm / unsubscribe / list_confirmed), double opt-in.
- `ui/newsletter.rs`: `subscribe` server fn + `SubscribeForm` (in the footer) + `notify_new_post`.
- Confirm/unsubscribe axum routes; **email-on-publish** wired into `save_doc`.
- Verified e2e: subscribe → confirm link logged → confirmed in DB; publishing a post
  emails the confirmed subscriber (logged).

**Phase 3 — Deploy artifacts**
- `Dockerfile` (multi-stage: `cargo leptos build --release` → `debian-slim` non-root runtime).
- `docker-compose.prod.yml` (app + postgres + caddy), `Caddyfile` (auto-TLS + security
  headers), `.dockerignore`, `scripts/backup.sh` (pg_dump), GitHub Actions `ci.yml`
  (fmt/clippy/test w/ postgres) + `deploy.yml` (build → GHCR; SSH deploy stub).
- **Verified:** release binary builds (server + wasm) and **serves correctly with the
  Docker-style `LEPTOS_*` env** — healthz, home, post page, and `/pkg` wasm+css all 200.
  (Full image build is ~15 min due to `cargo install cargo-leptos`; run via CI/locally.)

**MVP COMPLETE** — write posts in the browser · themed responsive public site · search ·
RSS/sitemap · newsletter · deploy-ready. Remaining to actually go live: set prod env
(`ADMIN_PASSWORD`, `SITE_URL`, `DOMAIN`, `POSTGRES_PASSWORD`), point DNS, `docker compose
-f docker-compose.prod.yml up -d`. For real emails, implement a provider `Mailer`.

## 2026-06-28 — Phase 2.5 complete (Admin auth + browser editor) ⭐

MVP core goal met: **posts can be written from the browser.**
- Migration `0002_users.sql`; `infra/auth.rs` (argon2 hash/verify, admin seed —
  `ADMIN_PASSWORD` required in prod, `admin/admin` in dev).
- Sessions via `tower-sessions` `MemoryStore` + `SessionManagerLayer`. Server-fn
  DB access switched to `Extension`-extracted pool (robust for POST + SSR).
- Repo: `upsert` (insert-or-update by slug), `delete`, `list_all`, `get_by_slug`.
- `ui/admin.rs`: `login`/`logout`/`list_admin`/`get_edit`/`save_doc`/`delete_doc`
  server fns (auth-guarded via `require_admin`); `LoginPage`, `AdminDashboard`,
  `EditorPage`/`EditorForm` (title/slug/summary/kind/status + markdown). Routes
  `/admin/login`, `/admin`, `/admin/new`, `/admin/edit/:slug`.
- **Verified end-to-end via curl:** login sets session + redirects; `/admin` guarded;
  wrong password rejected; **created a post through the editor → it renders on the
  site with syntax highlighting.** fmt + clippy clean; 6 tests pass; full build green.
- Note: sessions are in-memory (lost on restart — fine for single-admin MVP);
  swap to a Postgres session store later if desired.

## 2026-06-28 — Phase 2b (projects, about, feeds, search)

- Repo: `list_published_by_kind`, `search_published` (tsvector + `plainto_tsquery`).
- UI: `ProjectsList` (`/projects`), `DocPage` (shared for `/blog/:slug` and
  `/projects/:slug`), `AboutPage` (`/about`), styled 404 fallback, and a reactive
  search box on the home page (`search_posts` server fn).
- Feeds/SEO: `/feed.xml` (RSS) and `/sitemap.xml` axum routes (pool via `Extension`),
  base URL from `SITE_URL`. Seed now adds a project (`notiq`) + about page.
- Verified: all pages render, feed/sitemap valid. fmt + clippy clean; 6 tests pass.
- Deferred to post-MVP polish: theme presets + per-topic accents (light/dark works).

## 2026-06-28 — Decision: runtime-checked sqlx (ADR-011)

- Keep sqlx **runtime-checked** queries; drop the plan to adopt compile-time
  `query!` macros — they couple builds to a live DB and slow iteration. This is now
  a decision, not tech-debt. Updated CLAUDE.md SQL convention + ARCHITECTURE ADR-011.
- New follow-up (testing): add repository integration tests (`testcontainers`),
  since the compiler no longer verifies queries.

## 2026-06-28 — Phase 2a (Design system + nav + theming)

The site now wears the NotiQ brand with working navigation and theming.
- Ported full NotiQ tokens (dark + light) + components into `style/main.css`
  (nav, hero, post rows, project cards, prose/code, footer); responsive +
  reduced-motion.
- `ui/components.rs`: `SiteHeader` (logo + pill nav, active-section state via
  `use_location`) + `SiteFooter`, wired into the `App` layout.
- No-flash theme toggle: inline `THEME_JS` in shell `<head>` + global
  `__toggleTheme`; header button calls it via a wasm-only extern. `[data-theme=light]` ready.
- Verified: nav/active pill/theme script/hero/footer render; article styled.
  fmt + clippy clean; 6 tests pass; full build green.
- Remaining Phase 2 (→ 2b): projects/about pages, RSS/sitemap/404, search, theme presets.

## 2026-06-28 — Phase 1 complete (Render pipeline + schema + first page)

The render pipeline is live and content shows on the site.
- **Migration 0001:** `documents` + `tags` + `document_tags` (+ generated `search_tsv`
  tsvector + GIN index). Runs on startup.
- **domain:** `Document`/`Kind`/`Status` + `Slug` value object (validated, `from_title`).
- **app ports:** `Renderer`, `ContentRepository`, `Rendered`.
- **infra:** `MarkdownRenderer` (comrak GFM + syntect highlighting + reading time),
  `PgContentRepository` (sqlx), dev-only `seed_if_empty` (renders a real sample post).
- **ui:** `get_post`/`list_posts` `#[server]` fns + `BlogList` (`/`) and `PostPage`
  (`/blog/:slug`) via Resource/Suspense; DB pool reaches server fns through Leptos context.
- **Verified:** seed stores syntect-highlighted HTML; home lists the post; `/blog/:slug`
  SSR-renders heading + reading time + highlighted code + prose. 6 tests pass; fmt + clippy clean.
- **Tech-debt logged:** sqlx queries are runtime-checked for now (not compile-time
  `query!` macros) — see `docs/BUILD-STATE.md`.

## 2026-06-27 — Phase 0 complete (Foundation)

First application code. Leptos SSR + hydration app on axum, built with `cargo-leptos`.
- **Scaffold:** hexagonal layout — `config.rs`, `error.rs` (thiserror), `infra/db.rs`
  (Postgres pool + `sqlx::migrate!` runner), `server.rs` (router, tracing, graceful
  shutdown), `ui/app.rs` (Leptos shell + App + hydration). Server-only modules gated
  behind `#[cfg(feature = "ssr")]`.
- **Wiring:** `/healthz`; DB pool injected via Leptos `provide_context` (router state
  stays `LeptosOptions` — avoids a premature custom `AppState`); structured `tracing`.
- **Infra:** `docker-compose.yml` (Postgres 17), `.env`/`.env.example`, `justfile`,
  `style/main.css` (NotiQ tokens), `public/robots.txt`.
- **Fix:** global `DATABASE_URL` shadowed `.env`; resolved with debug-only
  `dotenv_override` (prod keeps real-env precedence). Root-cause, not a workaround.
- **Verified:** healthz ok, DB connected + `_sqlx_migrations` created, SSR renders,
  full server+WASM build green, `fmt` + `clippy -D warnings` clean.
- Versions resolved: leptos 0.8.14, axum 0.8.9, sqlx 0.8.6, wasm-bindgen 0.2.126.
- Resume notes in `docs/BUILD-STATE.md`.

## 2026-06-27 — Stack reversal + newsletter in MVP

- **Frontend → full Leptos (SSR + hydration) on axum** (ADR-009, ⛔ supersedes
  ADR-001 maud+HTMX). Reason: one cohesive Rust full-stack, no later view-system
  migration, fits the heavy interactive/theming roadmap. Costs accepted (steeper
  start, smaller ecosystem). Updated: ROADMAP §1/§2/§5/§6/§8/§13, ARCHITECTURE
  diagrams + ADRs, CLAUDE.md, memory.
- **Newsletter pulled into the MVP** (ADR-010) — new **Phase 2.7**: subscribers +
  double opt-in + email-on-publish via a transactional provider (`Mailer` port).
  Added `subscribers` table to the data model.
- MVP scope now: write posts (browser editor) · subscribers emailed on publish ·
  full themed responsive UI/UX · auth · deploy live.

## 2026-06-27 — Planning & design (no application code yet)

**Decisions locked**
- Stack: `axum` + `maud` (server-rendered) + HTMX + `sqlx`/Postgres. **No Leptos
  in MVP** (post-MVP, islands-only) — keeps the MVP on the backend-learning track.
- Authoring: **DB-backed CMS, browser-admin only.** Dropped the git/file markdown
  ingest — Postgres is the single source of truth.
- Hosting: single VPS (Hetzner/DO) + Caddy (auto-TLS) + docker-compose + GitHub Actions CD.
- MVP scope pulled a slice of Phase 5 forward: **minimal auth + browser editor**
  (markdown + HTMX preview) so posts can be authored in the browser at launch.
- Architecture: modular monolith, hexagonal (ports & adapters). Not microservices.

**Documents created**
- `docs/ROADMAP.md` — full plan (14 sections): decisions, design system, content
  pipeline, DB model, tech stack, project structure, hosting, MVP milestones
  (Phases 0–3 incl. 2.5 admin), post-MVP plan (Phases 4–12), rich-content
  capability matrix, theming system (light/dark + presets + per-topic accents),
  DevOps & CI/CD, architecture & extensibility, fasterthanlime-inspired ideas,
  and the rich-content end-goal (block/directive registry).
- `docs/ui_mockups.html` — interactive UI/UX mockups: 8 screens (home, blog, post,
  projects, project detail, about, Cmd-K, design system), 5 theme presets + custom
  accent picker + per-topic accents, pill-style nav with active state. Typography
  aligned exactly to `docs/notiq_portfolio.html` (weight 500, Plex Mono + Inter).
- `docs/notiq_portfolio.html` — design-system source + first project case study
  (pre-existing; the visual theme everything derives from).
- `CLAUDE.md` — coding conventions, hexagonal architecture, project structure,
  self-review checklist, and documentation discipline.
- `docs/INDEX.md` — documentation entry point / handoff guide.
- `docs/CHANGELOG.md` — this file.
- `docs/ARCHITECTURE.md` — living architecture: Mermaid diagrams (system, hexagonal
  layers, request flows, ER) + ADR decision log. Kept in sync with the code.

**Conventions added to `CLAUDE.md`**
- Self-review checklist before any code is declared done.
- Root-cause-over-workarounds: prefer simplifying adjacent code over local hacks.
- Documentation discipline: update CHANGELOG, INDEX, and ARCHITECTURE (diagrams +
  ADRs) in the same change; never let diagrams drift from code.
- Testing philosophy: quality over quantity — test real risk (invariants, use-case
  branches, render edge cases, repo queries); skip trivial/framework-guaranteed
  cases; tests must be self-explanatory.

**Roadmap additions**
- **Project case-study system** (ROADMAP §11): NotiQ's elements (architecture/ER
  diagrams, service cards, comm matrix, accordions, tabs, grids, decision lists)
  become a **reusable block/directive library** so any new project page is composed
  from them — never bespoke per-project HTML. Basic project pages in MVP (Phase 2);
  full block library in Phase 4. ADR-007.
- **Responsive / mobile-first** (ROADMAP §2, Phase 2, capability matrix): excellent
  mobile reading is an **MVP requirement** — fluid layout, collapsing nav, mobile
  TOC, scrollable code/tables, responsive images, reduced-motion. ADR-008.
- **New post-MVP phases (over-engineering, web-inspired)** — ROADMAP §10:
  - **Phase 13 — Digital garden & knowledge graph:** bidirectional `[[links]]`,
    backlinks, internal-link hover previews, growth stages, `note`/TIL kind, graph view.
  - **Phase 14 — Reader experience & delight:** reader prefs, focus mode, TTS,
    highlight-to-share, keyboard nav, interactive explorables, tasteful whimsy,
    in-browser terminal + `curl` content-negotiation access.
  - **Phase 15 — Personal data pages:** `/colophon`, `/uses`, `/now`, `/bookshelf`,
    `/changelog`, writing-stats dashboard, image power-blocks (comparison slider, etc.).
  - Mastery map extended; inspiration sources recorded (Josh Comeau, Ciechanowski,
    Maggie Appleton, Andy Matuschak, antfu, Tufte/Obsidian/IndieWeb). Note: live web
    search was rate-limited; drew on known sites — revisit with fresh search later.

**Status:** planning complete. Application code not started (Phase 0 next).
