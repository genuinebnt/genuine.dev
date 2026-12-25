# Redesign mockup — genuine.dev × anneal (2026-11-01)

**Status:** design proposal, not built. Nothing under `frontend/` uses these files yet.

## View it

- **In a browser:** open [`index.html`](index.html) (it forwards to `Index.dc.html`, a page linking
  every board). Works straight from disk, no server needed; the clickable boards respond to clicks
  and typing.
- **On the canvas:** <https://claude.ai/artifact/FXiNLTT2rp9FDwZFuPBgSB> (private; share it from its
  Share menu). Same files, laid out side by side.

**Keys in the browser build:** ⌘K or `/` search · `?` shortcuts · `T` light/dark/system · `Z` zen · `G` then a letter to jump · Esc back. The header's sun, moon or screen button takes every board through light, dark and system; the half-circle opens a picker for the theme family and accent. Both apply site-wide and are remembered.

How the browser build works: each board is a `.dc.html` file (a template plus a small
`class Component`). [`support.js`](support.js) is a standalone runtime for the subset the boards use
(`{{holes}}`, `<sc-for>`, `<sc-if>`, `<dc-import>`, events, `setState`). [`dc-files.js`](dc-files.js)
bundles every board so imports work from `file://`. **After editing any `.dc.html`, run
`python3 docs/redesign/bundle.py`.** Every change made on the canvas is copied here too.

**Building it:** [`IMPLEMENTATION.md`](IMPLEMENTATION.md) maps every board to routes, existing components and
backend work, with a phased build order.

## Boards

| Group | Boards |
|---|---|
| Start | `Index` — every page, one place |
| Read | `Main` (home) · `Writing` · `Post` · `Series` · `Topic` · `Wiki` · `WikiIndex` · `Projects` |
| Explore and comfort | `Graph` · `Discover` · `Zen` · `Search` (⌘K) · `Themes` · `Mobile` · `Mobile2` · `Extras` · `ReaderPlus` (highlights, what changed, series completion, feeds) · `Codebase` (multi-file code project block; design in [`CODEBASE.md`](CODEBASE.md)) · `Agent` (writing and reading assistant: editor with presence, block diffs, `/ai`, checks, outputs, packs and agents, capacity; design in [`../AGENT-PLAN.md`](../AGENT-PLAN.md)) · `AgentMotion` (agent-driven motion: presence banner, ring, pointer, text, block, explorer and preference changes, Undo run; AGENT-PLAN §32) · `EditorRoom` (editor: a simpler window, AI by stage, cuttings, purpose lines) |
| Admin | `Login` · `Library` · `Calendar` · `Editor` · `EditorParts` · `Analytics` (Readers + anneal's Server view) · `Notifications` · `Settings` (AI) · `SettingsMore` · `Publish` (public GitHub mirror) · `Deploy` (ship master from the admin, roll back, live log) · `ContentTools` (tags, redirects, series templates, ideas lane, pins) · `AuthorTools` · `Email` · `AdminTools` (subscribers, Trash, Images, review requests, missing pages, bulk edit, find and replace, background jobs) |
| Refresh (2026-12) | `Refresh01` to `Refresh38`: phone and desktop upgrades, agentic cards, editor panels, calendar extras, more components, motion, settings and analytics. Build map and lanes in [`REFRESH.md`](REFRESH.md), plan and owner review log in [`REFRESH-PLAN.md`](REFRESH-PLAN.md); stylesheet `refresh.css`, images in `refresh-img/` |
| Start a post | `StartPost1-Flow` (entry, strip, kind, promise, material, states) · `StartPost2-Draft` (interview, facts list, trace rule, outlines, drafting) · `StartPost3-Phone` (390 px); AGENT-PLAN §68.1; stylesheet `startpost.css` (sp-* only). One deviation from the first drawing: the cap state says *monthly*, because the only cap in Settings → AI is monthly |
| Files and voice | `AssistantFiles` (attaching, speaking, refusals, the sent message, 390 px); stylesheet `agentboards.css`, ADR 2026-12-22-assistant-files-and-voice |
| Agent boards A4 to A11 | `AgentChecks` (pick-up brief, passes, promise check, prose against code, cut to N, assumed knowledge, series continuity, reader questions) · `AgentBlockMenu` (block AI menu, image generation) · `AgentReaderTrust` · `AgentFeedback` (review triage, feedback, capture) · `AgentExtensions` (extension ladder) · `AgentScreens` (Screens page, Quality) · `AgentWorkflows` (workflow canvas, runs calendar, Tools, Agent specs); A9 working copies is not ported until the owner says yes; stylesheet `agentboards.css` (ab-* only) |
| Ask a drawing | `AskDrawing.html` (a page to try, not a `.dc.html`): tap a part of a drawing and ask, tick single changes, words linked to boxes, the same box on charts, structs, sliders and Mermaid, photo in. Approved 2026-12-22; AGENT-PLAN §70. Its ask box is now the one of `AskOnItem.html` |
| Ask on an item | `AskOnItem.html` (a page to try): the one small chat under a paragraph, a drawing or code. Versions, a field that improves the one looked at, Compare, what waits at a closed item. Desktop and phone. Approved 2026-12-25 ("Build it, but keep it out of the panel"); ADR 2026-12-25-asking-about-an-item-stays-with-the-item. The "Ask" under an item with nothing waiting stands for the Ask in the block's own bar |
| Auto model | `AutoModel.html`: "Who does your work" in Settings > AI, the kinds of job that moved with the way back, and the line that says which model an answer is by. Desktop and phone. The owner picked the idea on 2026-12-25 ("Ok auto card"); the picture was shown with the build |
| Blocks and pointing in the message box | `ChatBlocks.html` (a page to try): `/` picks a block and its fields (data, one setting, where it goes), `@` points at a post, a series, a section or a drawing. Desktop and phone. Approved 2026-12-25 ("Build both as drawn"). `@` is built (`frontend/lib/agent/pointAt.ts`); `/` with fields is built (`frontend/lib/agent/blockAsk.ts`); the places in the answer are built (`frontend/lib/agent/blockPlaces.ts`) |
| Read a post with its suggestions in it | `ReadFinished.html` (a page to try, not a `.dc.html`): Finished, Changes and Original, a mark at every change, Keep or Leave out, Apply that turns into Undo all. Desktop and phone. "Read it finished" approved 2026-12-22 |
| Assistant screens | `AssistantScreens.html` (a page to try, not a `.dc.html`): AI settings in six tabs with Data, what a suggestion was based on, files and code for Start a post, a note for one post or series, a message that waits its turn. Approved 2026-12-23 ("Build all of them") |
| AI in Analytics | `AiUsage.html` (a page to try): Overview and Log of what the AI used, how close the key is to its limits, what runs by itself, what did not work and why. Desktop and phone. Approved 2026-12-23 ("Build it as drawn") |
| Speed in Analytics | `SpeedPage.html` (a page to try): how fast pages felt, where the time went, right now, and a Log of every opened page; the two numbers in the header. Desktop and phone. Approved 2026-12-23 ("Build it as drawn") |
| Drawing and media | `DrawingAndMedia.html` (a page to try): a drawing that follows the text, `:::steps`, a box round boxes in `:::flow`, missing cases run in the sandbox, a cover from a chat, a small working toy in a sealed frame. Approved 2026-12-23 ("Build all six") |
| Needs a look | `NeedsALook.html`: the health findings on the admin home as cards that share one row, from one to more than fit, dark, and the phone. |
| System | `Kit` · `States` · `Empty` (first run) · `Errors` (401 403 404 410 429 500 503, offline) · `Shortcuts` · `Header` · `Footer` |

`folio.css` is the one stylesheet every board uses: anneal's tokens, header, page frame, cards,
tables, graph and workspace styles, plus genuine.dev's callout, aside, rail, reading pill and theme
families, all on the same tokens. **Start the implementation here.** `canvas.json` is the canvas index.

## Decisions the mockup makes

- **One design system.** Anneal's tokens, type scale (Inter, JetBrains Mono, Fira Code), radii and
  motion everywhere. Genuine.dev's callout, aside, left rail (`/discover`'s picker), reading pill and
  theme families are kept and redrawn in those tokens, not mixed in as a second style.
- **No "blog" in the UI.** The logo is the four-dot mark alone. Displayed paths use `/writing/` in
  place of `/blog/`; building this means renaming the route, with a redirect from the old path.
- **Merged and split pages.** Archive becomes the timeline view on All writing. Tags become filters on
  topic pages. Series index and detail share one page. Admin posts, series, wiki and pages become one
  Library. Comments come from GitHub Discussions (per `BLOG-PAGES-PLAN.md`). Discover stays its own
  screen because it answers by meaning, which the link graph can't. About, Now and Uses are dropped.
- **Admin from the public site:** when signed in, the header shows an edit pencil and the `gb` avatar
  (opens Library, Analytics, Settings); the admin header's "View site" goes back.
- **The block editor** follows `DOCUMENT-GRAMMAR.md` (every directive is a block with its own
  controls). It keeps every current editor feature: tab strip, layout toggles, formatting bar, the 24
  insert templates, media library, checks, history, publish dialog, AI suggest. Markdown stays as a
  view plus import and export.
- **Layout:** VS Code-style toggles collapse the left and right panels with an animated slide. The
  graph canvas always takes the full width; its panels float over it.
- **Ligatures in the reading font:** Inter has its own contextual alternates (`->` becomes an arrow,
  `2x3` becomes 2×3). `styles/_tokens.scss` says it has none, so they were never enabled for prose.
  `folio.css` turns on `liga`/`calt`/`dlig` for prose without changing the font.

## Open questions before building

1. **Read-through depth** (Analytics) needs a scroll-depth beacon in the backend.
2. **Public AI features** ("Ask" in ⌘K, passages in Discover) cost money per reader query; Settings
   has a switch for each and a monthly cap.
3. ~~**"Others asked"** on Discover shows aggregated reader searches. Keep it public, or limit it to the
   admin?~~ Decided 2026-11-01: public, built (ADR-061). A question shows once it was asked on two
   visitor-days.
4. **`/blog` → `/writing`** route rename (see above).
5. **New features** on the `Extras` board (runnable code, hover previews, glossary, TIL notes,
   newsletter archive, series download): pick which to build.

Numbers in the boards are sample data; post titles come from the dev seed.
