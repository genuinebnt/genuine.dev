# Coverage: app vs boards, both directions

Audit of 2026-11-02 on master `12253ee`. Read with [STATUS.md](STATUS.md) (per-board parity numbers) and
[PROGRESS.md](PROGRESS.md).

**Evidence used.** `frontend/parity/baseline.txt` (the committed harness run, dark theme, 1440px), a
class-level diff of every `*.dc.html` board against `frontend/` and `backend/crates/render`, a visible-copy diff
(every sentence a board draws, searched for in the app), and a reachability scan of `frontend/components`,
`hooks` and `lib`. The harness was **not re-run** for this audit (it needs a built backend with a database);
`bounds` mode only covers screens that need no sign-in, and all of those are already inside Home/Post/Series/Errors
threads' remit.

**Caveat on class diffs.** Many "missing classes" in `baseline.txt` are naming, not missing elements: the app
prefixes page-local classes (`cal-*` for the board's `c-*`, `lb-*`, `dsc-*`, `at-*`, `lg-*`, `wri-*`, `hm-*`,
`sp-*`). That breaks the harness's class matching and also breaks the owner's "port the board class names" rule
(see `reading-kit-naming`). It is the largest single cause of parity noise and is listed as its own row below.

---

## A. App surfaces with no board

| Surface | Where | Finding | Recommendation |
|---|---|---|---|
| `/admin/comments` | `app/admin/comments/page.tsx` | Comment moderation queue. No board draws it (Notifications only rings the bell, Settings has an on/off). Built on the old `PageHeader`, `admin-page`, `btn ghost`, `cmt-mod-*`, `ra del`, `AdminLogout`. | **Restyle to kit** (this audit's PR 1). Separate owner question: if comments move wholly to GitHub Discussions the page, `comments` table and `/api/admin/comments` go. |
| Rendered directive blocks: accordion, tabs, grid, service cards, stack, coverage grid, matrix, timeline, meta pills, signals, diagram, diagram sequence | `backend/crates/render/src/html.rs`, styles in `_misc-pages.scss`, `_reader.scss`, `_editor-inline.scss` | Live on posts, listed in the EditorParts Insert menu, but **no board draws how they read**. Kit "Content blocks" only draws callout, aside, quote, details, footnote, code. Their CSS is the old design (`svc-card`, `phase`, `concept-card`, `stack-item`, `cov-item`). Only `:::diagram-sequence` (Post's player) and callout/aside have board styling. | **Done 2026-11-02**: Kit board has a "Reading blocks" section; `_reading-blocks.scss` restyles every block on it and the old duplicate rules are deleted. `now-*`/`uses-*` directive classes (`now-status`, `now-chips`...) are the one old island left. |
| Other rendered directives: `:::ctf-*` banner (`CtfBanner.tsx`), `Mermaid` output classes | `components/CtfBanner.tsx`, `_reader.scss` | No board; CTF banner is old styled. | Owner call: keep the CTF banner? If yes, add to the same Kit section; if not, delete. |
| Loading text | `admin/comments`, `editor/LeftPanels.tsx:305`, `editor/Dialogs.tsx:407` ("Loading…") | No loading-state pattern in the Kit board; Library and Home have bespoke skeletons, the rest print "Loading…". There is no `loading.tsx` anywhere in `app/`. | **Add to Kit/States**: one skeleton row (the Kit already draws `k-shim`), then use it. Not cheap, so not in the PRs. |
| Editor "Opening the editor…" / "not found" states | `admin/edit/[slug]`, `admin/new` | `ed-state` text only; EditorParts has no empty/error state. | Add to EditorParts, low priority. |
| `/wiki/[book]` | `app/wiki/[book]/page.tsx` | WikiIndex draws the shelf of books, Wiki draws a page. A book's own landing page is drawn by neither; the route reuses the page renderer with the book's slug. | Confirm with owner it is intentional; otherwise add a board. |
| Post references (`components/post/PostReferences.tsx`, Editor → Document → References) | `frontend/components/post/`, `components/editor/ReferencesFold.tsx` | Added 2026-12-13 at the owner's request (anneal lists external papers, blogs, articles and videos at the end of a page). Drawn 2026-12-20 in `EditorAssist.dc.html` ("references" and "references · states"); the reader list is "Sources and further reading" with citation marks. Built from the keep-reading card and anneal's source cards (`.rd-srcs`), kit inputs and `Select`/`Typeahead`. | Done: the EditorAssist board is the target. |
| `/r/[token]` reader-side review page | `components/review/ReviewDraft.tsx` | AuthorTools draws the owner side (links, thread). The reviewer's own screen has no board. | Add a small board or fold into AuthorTools. |
| Social card art | `app/social/[slug]`, `SocialCardArt.tsx` | AuthorTools draws the card preview; the route output itself is an image. | None; covered. |
| Settings sections: appearance, navigation, topics, comments, site, AI, newsletter, security (`Security` board) | `app/admin/settings/*` | All drawn by Settings/SettingsMore (copy diff: SettingsMore 0 of 13 sentences missing). | None. |
| `/admin/pages`, `/posts`, `/series`, `/wiki`, `/admin/new` | thin wrappers over `LibraryBoard` / editor | Library views and the Editor "New document" menu. | None. |
| `PanelDocPage`, `DocArticle`, `SeriesBanner`, `usePhaseAccordion`, `useScrollSpy`, `lib/pageToc`, `lib/scheduleDateTime` | `frontend/components`, `hooks`, `lib` | **Dead code**: nothing imports them (`scheduleDateTime` only from its own test). They are the old About/Now/Uses panels, the old article shell, the old series banner and the pre-redesign schedule helper. | **Delete** (PR 1), with the `now-*`, `uses-*`, `panel-prose`, `series-banner*` CSS they alone used. |
| Dead selectors | `_admin-extras.scss`, `_content-lists.scss` (`pt-*`), `_components.scss` (`divider5`, `link-danger`), `_misc-pages.scss` (`admin-s`), `_motion.scss` (`k-bump k-halo k-hinted k-sheen`), `_reading-kit.scss` (`cov-*`, `k-g4`, `k-rule3`, `k-st-arch`, `k-st-sched`, `ly-ring`, `ly-sub`) | Class names that appear in no TS, TSX or Rust. | Delete in PR 1, except the `_reading-kit` and `_motion` ones, which belong to the Home/Writing and Effects threads. |
| Old classes still in use | `.chips`/`.chip` in `editor/BlockTab.tsx`, `editor/LeftPanels.tsx`, `admin/library/PublishingCalendar.tsx`; `.btn`, `.search`, `.ra` | Old-style names outside the kit. | Editor and Calendar threads own those files; hand them this row. |
| Class prefixes that differ from the boards | `cal-*`, `lb-*`, `dsc-*`, `at-*`, `lg-*`, `wri-*`, `hm-*`, `sp-*`, `ft2-*`, `rdl-*` | Board names (`c-*`, `an-*`, `rail-*`...) were renamed, so the harness reports them as missing and a verbatim port is not verifiable. | Per-thread: rename to the board's class, or give the harness an alias map (`parity/screens.mjs`). Alias map is the cheaper way to get real numbers. |

## B. Board elements not built

Status key: **built** (verified in source), **partial**, **not built**, **by design** (owner removed it).
"Owner" is the thread that has the area, from the project memory; "none" means nobody holds it today.

| Board | Element | Status | Owner thread |
|---|---|---|---|
| Extras | Runnable code blocks (Run button, sandboxed runner output) | built (`lib/runnableBlocks.ts`, `crates/runner`; editing before re-run not built, see RUNNABLE-CODE.md) | n/a |
| Codebase | Multi-file code project block (reader, phone, editor, run) | reader built (CP0-CP2); editor, import and Run not built; design in CODEBASE.md | none |
| Agent | Writing and reading assistant: presence, proposals, block diffs, `/ai`, checks, outputs, packs and agents, capacity, insights, chat screen, floating panel, loading and long-task states | not built; design in AGENT-PLAN.md and AGENT-ARCHITECTURE.md (ADR-110 proposed), awaiting the owner's answers and a phase to start | Agent thread |
| EditorAssist | Editor assistant tools: one tool registry, select anything, references, writing style, Edit with AI, convert and make it visual | drawn 2026-12-20, awaiting approval; logic modules built (`lib/editor/convert.ts`, `lib/referenceDetect.ts`, `lib/editor/styleChecks.ts`), screens not built | Editor assistant thread |
| AgentMotion | Agent-driven motion: presence banner states, target ring, pointer, streamed text, block, explorer and preference changes, Undo run, 390 px, reduced motion | drawn 2026-12-22, approved 2026-12-22 ("Build all as drawn"); all built 2026-12-22 | Agent thread |
| AssistantForms | A form the assistant filled in: marked fields with the old value and Undo, the save bar, 390 px | approved 2026-12-24 ("As drawn"); built 2026-12-24 | Agent thread |
| AdminTools | Subscribers and sent email, Trash, Images, review requests, missing pages, bulk edit, find and replace, background jobs, publish check, image backup, 390 px | drawn 2026-12-22, approved 2026-12-22 ("Build all as drawn"); being built | Admin tools thread |
| AiUsage | Analytics → AI, Overview and Log, desktop and phone; usage cards leave Settings → AI | approved 2026-12-23 ("Build it as drawn"); built 2026-12-23 | AI usage thread |
| SpeedPage | Analytics → Speed, Overview and Log, desktop and phone; server and network in the admin header | approved 2026-12-23 ("Build it as drawn"); built 2026-12-23. The header drops the words "Server" and "Network" on windows up to 1560px | Speed thread |
| AssistantScreens | AI settings in six tabs with Data; what a suggestion was based on; Start a post from files and code; note for one post or series; waiting message | approved 2026-12-23 ("Build all of them"); all five built 2026-12-23 | Agent thread |
| DrawingAndMedia | a drawing that follows the text; numbered steps; a box round boxes; missing cases run in the sandbox; a cover from a chat; a small working toy | approved 2026-12-23 ("Build all six"); built 2026-12-23 | Agent thread |
| EditorRoom | Editor window with three rows and a page-only Zen, AI tab by stage, cuttings in History, purpose lines in Outline, 390 px | approved 2026-12-22 ("Build all four as drawn"); all four built | Editor review thread |
| Extras | Hover previews on links, wikilinks, footnotes | built (`post/LinkPreview.tsx`), redrawn with the links as small buttons on `Refresh55-Links.html` | n/a |
| Extras | Glossary (A–Z page, hovercards) | not built | Extras/ReaderPlus |
| Extras | TIL notes feed (and `/til.xml`) | not built | Extras/ReaderPlus |
| Extras | Newsletter archive on the web | built, now part of `/follow` (`follow/ByEmail.tsx`, board `Refresh58-Follow.html`) | n/a |
| Extras | "Take it with you": series as EPUB / PDF / Print | not built | Extras/ReaderPlus |
| ReaderPlus | Highlights, notes, export as Markdown, share quote | built | n/a |
| ReaderPlus | What changed (note list, updated badge) | built (`post/WhatChanged.tsx`, `ChangeNotes`) | n/a |
| ReaderPlus | Series completion | built (`series/SeriesDone.tsx`) | n/a |
| ReaderPlus | Per-topic and per-series feeds page | built, now part of `/follow` (`feeds/FeedPicker.tsx`, board `Refresh58-Follow.html`) | n/a |
| Themes | Mode, theme list, accent, motion toggles, ⌘⇧L | built (`header/ThemePicker.tsx`) | n/a |
| Notifications | Panel: summary tiles, Needs you, Earlier, links | built | n/a |
| Notifications | 4th summary tile "34% AI budget" | built (share of the monthly cap) | n/a |
| Notifications | Footer link "Notification settings" | partial (link reads "Settings" and goes to the site section) | none |
| Notifications | Row kinds: reindex stopped, backup took longer than usual, newsletter opened % | partial; backup and open-rate rows need backend events (the site does no open tracking, owner decision) | none |
| EditorParts | Insert menu: Rainbow divider, Signal list (tagged), Portfolio hero, Case-study footer links | **by design**: removed with the project kind; the board now shows the 20 templates the menu has | n/a |
| EditorParts | Insert menu "describe it instead" (AI block from a prompt) | built | n/a |
| EditorParts | Media library: "Delete 4 unused" | built | n/a |
| EditorParts | Toast "Merged edits from your phone, no conflicts" | not built (no cross-device merge) | Editor |
| EditorParts | Publish dialog: "Open a GitHub Discussion" step | not built; waits on the Discussions token and the comments decision | Editor |
| WritingFlow | Preview at phone, tablet, desktop in dark or light; publish checks (Must fix, Worth a look, Notes, Looks good, search and share previews); Published step (link, share text, card, what happened) | built (`PreviewPane`, `PublishDialog`, ADR-107) | Editor |
| EditorParts | New document menu: "Next part of a series" | built (`Dialogs.tsx`) | n/a |
| EditorParts | Link, image, table handles, diagram sequence, timeline, history compare, shortcuts, AI titles | built | n/a |
| Empty | First-run checklist, empty Home, empty Analytics, graph with <3 pages, series with no parts, search with no result | built (`LibraryFirstRun`, `HomeEmpty`, `AnalyticsReaders`, `GraphEmpty`, `SeriesParts`, `SearchPalette`) | n/a |
| Empty | Search "Suggest it as a topic" | built (`search_suggestions`, `POST /api/search/suggestions`, rings the bell once per wording) | n/a |
| Empty | Analytics "See a full example" | not built | none |
| Kit | Component sheet. Skeleton / shimmer row, tooltip, avatars, ring, pagination | partial: `k-shim` exists but no skeleton component; avatars and rings are page-local | none |
| Calendar | "Plan the month" action, goal and streak line, "Schedule Thu 13" suggestion, drag hint | partial; streak exists, the plan/suggestion copy does not | Library |
| Library | Brief cards ("is ready", "readers asked 8×", "draft one from your notes?"), "Next Tue 09:00" | partial (`LibraryBrief`, `LibraryAside`); the readers-asked card needs search-miss data | Library |
| Analytics | Newsletter "clicked through", GitHub comments, "awaiting your reply", requests per minute, "containers on the VPS" | partial. Containers: **by design** (Docker socket stays off the API). Others need counters. | Analytics |
| Discover | "Save as reading list" | built (bookmarks every step; Writing lists them under Saved) | n/a |
| Discover | Similarity labels ("far, but related · 0.52", "different topic, same idea") | built (`SurpriseView`) | n/a |
| Shortcuts | "Highlight selection" key | built (H; it is on the sheet) | n/a |
| Email | New-post and confirm emails | built | n/a |
| Email | TIL email, "Updated" email (what changed) | not built; wait on TIL and What-changed notify | Extras/ReaderPlus |
| Errors | 401, 403, 404, 410, 429, 500, 503, offline | built (`admin/layout.tsx`, `forbidden`, `not-found`, `gone`, `slow-down`, `error.tsx`, `offline`). 503 "upgrading Postgres" with migration progress: not built (500/503 share the API-unreachable screen) | Errors |
| Login | Left terminal panel live facts (`curl -s /api/health`, queue --scheduled), "preview a state" | partial | none |
| Mobile, Mobile2 | Phone sheets for ToC, reading tools, explore, admin | measured in harness; 64 and 66 deviations | each page's thread |
| Projects | Whole board | **by design** (ADR-052) | n/a |
| Index | Board directory | not a product screen | n/a |
| Header, Footer | Shared classes (`.av .dot .logo .mk .hd-vsep .bell .hd-ring .skip`) reported missing on every board | the app names them `hd-av hd-dot hd-logo hd-mk...`; same naming gap as above | Header |
| Main, Writing, Series, Topic, Wiki, WikiIndex, Post, Zen, Search, Settings, Email | Class-level misses per `baseline.txt` | see STATUS.md; largely naming (rows above) plus the Post/Topic gaps already listed there | Post, Home, Series threads |

## What this audit changes in code

PR 1 (this thread): rebuild `/admin/comments` from the kit, delete the dead components, hooks, lib files and
selectors named in section A. Nothing under Post, Home, Series, Library, editor panels, graph, analytics, palette
or dropdown components is touched.

## Questions for the owner

1. Are native comments retired in favour of GitHub Discussions? If yes, `/admin/comments`, the `comments`
   table and the admin API go too.
2. Reading blocks (accordion, tabs, cards, grid, stack, timeline, matrix): add them to the Kit board so they can
   be restyled? Until then they stay on the old design.
3. Keep the CTF banner?
