# What you can ask the writing agent

The owner's list of things to ask while writing (2026-12-13), mapped onto the design: what the agent does, which tools or
actions it uses, the action tier ([AGENT-ARCHITECTURE.md §10](AGENT-ARCHITECTURE.md)) and the phase that delivers it
([AGENT-PLAN.md](AGENT-PLAN.md) §29). Nothing is built. Tiers: **T0** view, **T1** draft edit (propose, or live in auto-apply
mode on drafts), **T2** preference, **T3** publish-class (prepare only, you press the final button).

## Request by request

| # | You ask | What the agent does | Tools and actions | Tier | Phase | Notes and gaps |
|---|---|---|---|---|---|---|
| 1 | Title ideas, content ideas | Offers several titles as cards. For content ideas it looks at what you have written, the ideas backlog, Discover asks and analytics, and names gaps | `search_posts`, `list_ideas`, `get_analytics_summary`, `propose_metadata` | T1 | Titles P1; ideas from your corpus and analytics P2 | Reads `ideas.rs` and `content_planning.rs`, which exist |
| 2 | Content | Drafts a section at the cursor, streamed as `.ai-ins`, in your voice | `get_draft`, `propose_edit`, skill `voice` | T1 | P1; voice memory P2 | Style sheet and approved memories keep the voice consistent |
| 3 | Grammar | Reads the local grammar checker's findings, groups them, proposes fixes, "fix all" as one card | `get_diagnostics` (harper, ADR-084), `propose_edit` | T1 | P1 | The checker is free and local; the agent only decides and explains |
| 4 | Structure | Reads the outline, finds weak order, missing sections, heading jumps; proposes moves, merges, splits | `get_outline`, `propose_restructure` (block operations), `editor.moveBlock` | T1 | Read P1; restructure P2; moves animate P3 | Moves show as a FLIP animation before you accept |
| 5 | References to read | Finds candidates, checks each link, fills the references editor | `search_posts`, `web_search`, `fetch_url`, `propose_reference` (the References editor, ADR-112) | T1 | From your own site P2; **live web P5** | **Gap:** no live web search until P5. Until then it suggests from your posts, wiki and memories, and says it cannot verify outside links |
| 6 | SVGs, animations, diagrams, Mermaid, generated assets | Writes SVG in the anneal style, animated SVG, diagram steps, Mermaid, and picks or composes a cover animation | `propose_svg`, `propose_block` (`diagram`, `diagram-sequence`, `mermaid`), `propose_cover`, skills `svg-for-articles`, `cover-animations` | T1 | P3 | SVG passes a new sanitizer. Mermaid is checked with the Mermaid parser before you see it, and an error goes back to the model. Raster images are not planned |
| 7 | Review | A reviewer in a fresh context reads the draft and leaves anchored notes: clarity, order, unsupported claims, missing links, accessibility | role `verifier`, skill `editor-review`, `propose_comment` | T1 | Basic P1; separate reviewer P4 | Notes are cards attached to ranges, not edits |
| 8 | Rewrite | Rewrites a selection or section: shorter, clearer, different tone, with a diff | `get_selection`, `propose_edit` | T1 | P1 | Exists today as the Rewrite feature; moves onto the harness |
| 9 | Delete | **Text, blocks, files in a code project**: removes them, undoable. **A post, series or upload**: opens the delete dialog | `editor.deleteBlock`, explorer actions; `prepare_delete` | T1 / T3 | Text and blocks P1; posts and uploads P5 | Deleting a post is prepare-only, as decided |
| 10 | Schedule | Suggests a slot from your calendar and analytics and opens the schedule dialog with checks run | `get_calendar`, `prepare_schedule` | T3 | P5 | Prepare-only, as decided. You press the final button |
| 11 | Remember old blogs and conversations | Answers from everything you published and from past runs; proposes memories of your decisions | retrieval over posts, `search_runs`, `propose_memory` | read, T1 | P2 | Conversations are stored per owner. The existing ⌘K chat history (`ai_chat`) should merge into run history: open question |
| 12 | History | Answers "what changed since Tuesday", shows a diff between revisions | `list_revisions`, `diff_revisions` (ADR-087) | read | P2 | |
| 13 | Undo and redo | Undo or redo editor steps, restore a revision, **Undo run** reverts everything one run did | `editor.undo`, `editor.redo`, `propose_restore_revision` | T0 / T1 | P1; Undo run P2 | Restoring on a published post is staged for your Save |
| 14 | Restructure words and sentences | Reworks sentence order, splits long sentences, offers variants as small cards | `propose_edit` at sentence level | T1 | P1 | |
| 15 | Callouts, asides and other blocks | Chooses where a block helps and inserts it: callout, aside, cards, tabs, timeline, accordion, quote, matrix, decision | `editor.insertBlock`, `propose_block`, skill `article-blocks` | T1 | Insert P1; placement judgement P3 | Every block is parsed by the codec before the card appears |
| 16 | Link items | Suggests `[[wikilinks]]`, related posts and series neighbours, glossary terms; inserts the ones you accept | `search_posts`, `graph_neighbours`, `propose_edit` | T1 | P2 | Uses the corpus graph and the existing "more like this" |
| 17 | Run programs | Runs a code block from your draft in the sandbox and reads the output | `run_code` through the runner service | exec (quota) | **P4** (single file); multi-file with the code-project runner | **Gap:** today Run executes only *published* Markdown, by design. The agent needs an admin-only path for drafts with the same sandbox. Also depends on you setting the runner environment (still an owner TODO) |
| 18 | Create code and tests | Writes the code, and tests, as fences or as files of a code project | `propose_edit`, explorer actions, `propose_block` | T1 | P1 (text); runs P4 | The sandbox has no network, so **std-only**: Rust `#[test]` and `rustc --test`, Python `unittest`, Node `node:test`. Each needs a test mode in the runner |
| 19 | Fix code and tests | Loop: run, read the error (file and line), propose a fix, run again, at most three rounds | `run_code`, `propose_edit`, verifier | T1 + exec | P4 | The runner is the verifier. Stops on the stop rules, shows each round |
| 20 | Benchmarks and suggestions | Writes a std-only benchmark (warm-up, repeats, median, spread), runs it, explains the result and suggests changes, re-runs to compare | `run_code`, `propose_edit` | T1 + exec | P4 to P6 | **Gap:** the sandbox has one shared CPU, no crates (no criterion) and a 10 to 30 s limit, so timings are **indicative only** and are labelled so. For real numbers it gives you the script for your own machine |

## Also cheap to add, because the same tools cover them

- Summary, tags, alt text for images (exist today; move onto the harness, P1).
- SEO description, newsletter blurb and social snippet: text proposals (T1). **Sending** the newsletter stays prepare-only.
- Accessibility audit: heading order, alt text, SVG `title` and `desc`, contrast of generated colours (deterministic checks plus a note).
- Terminology consistency against your glossary; "you used X in three posts and Y here".
- Series planning: parts, order, what is missing, using the series records.
- Outline to draft, draft to outline, section by section with a check after each.
- Fact check against your own code: run the snippet and compare the output with what the text claims.

## What you can do at the end of each phase

| After | You can use |
|---|---|
| **P1** | Titles, summary, tags, alt text, grammar fixes, rewrite, restructure at sentence level, content drafts, insert blocks, undo and redo, basic review, delete text and blocks. All with live-streamed cards, a cost meter and a trace of every run |
| **P2** | Memory of your decisions and voice, answers from all your old posts and past conversations, history and diffs, links and related posts, auto-apply for drafts, Undo run, reference ideas from your own site, restructure proposals |
| **P3** | SVGs, animated SVGs, diagrams, Mermaid, cover animations, placement of callouts and other blocks, explorer and code-project actions, agent-driven animations |
| **P4** | Separate reviewer, run programs, create and fix code and tests, indicative benchmarks, candidates in parallel, model routing and caching |
| **P5** | Live web and reference research, schedule, publish and delete preparation, MCP from your own Claude Desktop or Claude Code, background suggestions in an inbox |
| **P6** | Sandboxed interactive widgets, screenshots as a check, multi-file runs if not already done |

## Open points this list raised

1. **Run on drafts** needs an admin-only runner path and the runner environment set (owner TODO). Pull it forward? It is P4 here.
2. **Test modes in the runner** (Rust `--test`, `unittest`, `node:test`, `go test`) are runner changes, not agent work.
3. **Merge the ⌘K chat history into run history** so conversations live in one place?
4. **Live web** is P5. If references research matters sooner, the hardened fetch tool can move to P2 with search added later.
