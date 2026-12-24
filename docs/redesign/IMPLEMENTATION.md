# Implementing the redesign

**Status:** plan, nothing built yet (2026-11-01). **Spec:** the boards in this folder (open
[`index.html`](index.html)). Read [`README.md`](README.md) first for what each board is and the decisions
already made.

The boards are the visual spec; this doc is the build plan. When a board and this doc disagree, the board
wins on looks and this doc wins on scope and order.

---

## 1. Principles

- **One system.** Everything is styled from one token set and one component vocabulary. Don't port a
  board's markup class by class; port the *component* (`folio.css` section) once, then use it everywhere.
- **Reuse before rewrite.** Most behaviour already exists (see §4). The redesign is mostly chrome, layout and
  styling, plus a short list of new backend features (§5).
- **Additive migrations.** New tables and columns; no destructive changes to `documents`, `page_views` or
  `subscribers`. The `comments` table goes only after the GitHub move is live and checked (§5.3).
- **Ship in slices** that each leave the site working (§7).
- **No workarounds; rework when the design calls for it.** If a feature doesn't fit cleanly, fix the
  structure it doesn't fit: the type, the boundary, the schema, the module split. Don't patch around it.
  A larger change that leaves the code simpler beats a small one that adds a special case, a flag, a
  second parser or a regex standing in for a grammar. This applies to the existing code the redesign
  touches, not only to new code. §4 ("Rendering, parsing and search") lists the reworks found so far;
  add to it whenever another one turns up, rather than shipping around it.
- **Replace, don't accumulate, in frontend and backend alike.** When a slice switches something over,
  it deletes the code it replaces in the same change. On the frontend that means old components, SCSS
  partials and selectors, hooks, localStorage keys and their tests. On the backend it means handlers
  and routes nothing calls anymore, repo functions, settings keys, DTO fields, and columns or tables
  (dropped in a migration once the data is moved). No compatibility shims, no `legacy`/`v2` twins kept side by side, no dead flags. Old
  *URLs* are the one exception: they get a permanent redirect, because links to them exist outside
  the codebase. §6 lists what each phase deletes.

---

## 2. Styles: from `folio.css` to `frontend/styles/`

`folio.css` is written as plain CSS so the boards can run anywhere. In the app it becomes SCSS partials,
same names, same values.

| `folio.css` section | Target | Notes |
|---|---|---|
| tokens (`.t-dark` / `.t-light`), theme families, accents | `_tokens.scss` | Scope moves from classes to `html[data-theme]`, `html[data-family]`, `html[data-accent]`. Keep the existing `ThemeBootScript` so the attributes are set before paint (no flash). |
| base, resets (`:where(...)`), focus, selection | `_base.scss` | Resets **must** stay at zero specificity (`:where`); see the class-collision note below. |
| header (`.hdr`, `.hd-*`), progress, skip link | `_nav-chrome.scss` (replace) | Fixed, not sticky. Pill tabs for tier 2. |
| page frame (`.ly-*`), rail (`.rail-*`), cards, chips, tables | `_components.scss`, `_content-lists.scss` | `.rail` is today's `.disc-rail`, generalised. |
| prose, callout, aside, code, player | `_reader.scss`, `_code-highlight.scss` | Callout/aside keep today's anatomy on the new tokens. Code lines are `display:block` (flex drops indentation). |
| graph (`.gr-*`), discover | `_explore.scss` | |
| editor (`.vs`, `.vtab`, `.tstrip`, `.ed-*`, `.ai-*`) | `_editor.scss` (scoped to `.ed-ws`), `_editor-inline.scss` | |
| analytics (`.ax-*` from anneal, `.an-*`) | new `_analytics.scss` | Drop `react-grid-layout` styles; size classes `.ax-s/.ax-m/.ax-l/.ax-xl` replace free resizing. |
| calendar (`.c-*` from anneal), notifications (`.nt-*` from anneal) | new `_calendar.scss`, `_notifications.scss` | |
| motion, glass, covers (`.cov-*`), rgb words | `_motion.scss` (new) | All gated by `prefers-reduced-motion`. |

**Class collisions bit six times in the mockup** (`.md`, `.lg`, `.tip`, `.ghost`, `.sel`, `.tg`): a short
global class matched a scoped one from anneal. In the app use CSS-module-like prefixes per component, or keep
global classes at two words minimum (`.tipx`, `.selbtn`, `.tgl` are the current names).

Fonts: Inter (reading), JetBrains Mono (labels), Fira Code (code), through the existing `lib/fonts.ts`
settings. Turn on `liga`/`calt`/`dlig` for prose (`_tokens.scss`'s comment that Inter has no `calt` is
wrong; fix it).

---

## 3. Shell

| Piece | Board | Today | Work |
|---|---|---|---|
| Header, two tiers, areas with read-progress rings | `Header` | `Nav.tsx`, `AppChrome.tsx`, `lib/navbar.ts` | Rebuild markup; keep `navbar.ts` config (areas and widgets become settings, see `SettingsMore`). |
| Scroll progress (colour reveal) | `Header` | `ReadingProgress.tsx` | Move into the header, all pages. |
| Theme/accent picker | `Header`, `Themes` | `lib/theme.ts`, `themePalettes.ts`, `customTheme.ts` | Picker sets the three `html` attributes and `localStorage`; existing families map 1:1. |
| ⌘K | `Search` | `components/search/*`, `lib/search/*` | ✅ Built. Replaced `CommandPalette.tsx` and `CommandPaletteAiChat.tsx`; see the deviations and CHANGELOG. |
| Keyboard shortcuts + `?` sheet | `Shortcuts` | `KeyboardShortcuts.tsx` | Add `G`-then-letter jumps, `T`, `Z`. |
| Reading pill | `Post`, `Zen` | `ReadingTools.tsx` | Restyle; add notes mode, ligature toggle; dock beside the rail when the rail is open. |
| Footer | `Footer` | `Footer.tsx` | Rebuild; newsletter form reuses `Subscribe.tsx` logic. |
| Admin entry from the site | `Header` | `EditButton.tsx` | Pencil + avatar when signed in; avatar opens Library/Analytics/Settings. |

---

## 4. Pages: board → route → what to reuse

| Board | Route | Reuse | New |
|---|---|---|---|
| `Main` | `/` | `HomePage.tsx`, `lib/homePage.ts` | Featured (admin-pinned) lead + three; continue-reading strip; animated covers; topic cards; year density. |
| `Writing` | `/writing` (was `/blog`) | `WritingIndex.tsx`, `PostRows.tsx`, `ArticleTable.tsx` | Rail; list / grid / timeline (timeline replaces the planned `/blog/archive`). ✅ Built (`components/writing/WritingPage.tsx`, `lib/writing.ts`). Deviations: no pagination in timeline; the table hides columns when the middle is narrow. |
| `Post` | `/writing/[slug]` | `DocArticle.tsx`, `ReadingTools.tsx`, `Reactions.tsx` | Player block, side notes, like (single kind), GitHub comments, collapsible rails. |
| `Series` | `/series`, `/series/[slug]` | `SeriesList.tsx`, `lib/series.ts` | One page with a rail; needs the series record (§5.1). |
| `Topic` | `/topics/[topic]` | `lib/topic.ts`, `/tags/*` | ✅ Built (`components/topic/TopicView.tsx`, `lib/topicPage.ts`). Tags are filters; `/tags/*` redirects; per-topic feeds. |
| `Wiki`, `WikiIndex` | `/wiki`, `/wiki/[book]/[slug]` | `WikiBookList.tsx`, `lib/wiki.ts` | Chapters inside the book card; centred article. ✅ Built. Deviations: the board draws only the Books view, so A–Z and Recently changed use the Writing board's table; History labels are derived from the versions (created, retitled, ± words, edited) because revisions carry no note; topic chips show the topic key until the topic record lands. |
| `Projects` | — | — | ⛔ Not built: the owner removed projects from the site (2026-11-01, ADR-052). |
| `Graph` | `/graph` | `CorpusGraph.tsx` | Full-bleed canvas, floating panels, start/neighbours/path modes. |
| `Discover` | `/discover` | `DiscoverSourcePicker.tsx`, `DiscoverInternals.tsx` | Typed question, passages, map, surprise (§5.6). |
| `Zen`, `Themes` | (modes, not routes) | `ReadingTools.tsx`, theme libs | |
| `Errors`, `States`, `Empty` | `not-found.tsx`, `error.tsx`, `/offline`, newsletter routes | existing | 401/403/410/429/503 pages; first-run checklist. |
| `Login` | `/admin/login` | current page logic (attempts, show/hide) | Two-column layout. |
| `Library` | `/admin` | `adminDocs.ts`, `adminSeries.ts`, `adminWiki.ts`, `AdminGridCard.tsx` | One table/board for all kinds; bulk actions; replaces `/admin/series`, `/admin/wiki`. |
| `SampleContent` | `/admin/settings/sample-content` | `app/admin/settings/sample-content/page.tsx`, `lib/admin/contentSafety.ts` | ✅ Built (ADR-103): show or hide the demo content, with a counted preview before hiding. |
| `Backup` | `/admin/settings/backup` | `app/admin/settings/backup/page.tsx` | ✅ Built (ADR-104): private repo, sealed token, schedule, Back up now, run list, import preview. |
| `Calendar` | `/admin/calendar` | `scheduleDateTime.ts`, `PublishModal.tsx` | Month grid (anneal's calendar), drag to reschedule. |
| `Editor`, `EditorParts` | `/admin/edit/[slug]`, `/admin/new` | `EditorForm.tsx`, `components/editor/*` (TipTap) | One WYSIWYG canvas instead of the split view (below); activity bar, collapsible panels, block NodeViews per `DOCUMENT-GRAMMAR.md`, AI surfaces. Keep TipTap. |
| `Analytics` | `/admin/settings/analytics` → `/admin/analytics` | `/admin/analytics*` APIs | Readers + Server (anneal's widgets); replace the `AnalyticsDashboard.tsx` grid per the widget layout rule below. |
| `Featured` | `/admin/settings/featured` | `app/admin/settings/featured/page.tsx`, `FeaturedPreview.tsx`, `lib/featured.ts` | ✅ Built: pick, drag-reorder and remove the articles Home features (first = lead card), with a live preview from the same `featuredSlots` Home uses. The editor's "Feature on home" switch writes the same list (ADR-088). |
| `Settings`, `SettingsMore` | `/admin/settings/*` | existing settings pages | ✅ Built: one rail page (Site, Appearance, Navigation, Topics, AI, Newsletter, Analytics and comments); AI feature switches, budget and usage log. |
| `Notifications` | panel from the header | `notifications` table, `/admin/notifications/ws` | Restyle; more kinds (§5.8). |
| `Email` | `/admin/settings/newsletter` | `lettre` mailer | ✅ Built: HTML + text emails, light/dark, one-click unsubscribe, per-topic subscriptions, preview and test send. |
| `ReaderPlus`, `AuthorTools`, `Extras` | various | | New features; build after the core (§7, phase 5). |

---

### Analytics widget layout

> ⛔ Superseded (2026-11-01): the Analytics board's own note fixes every widget in place, so the two views
> were built with fixed widgets and no drag hook. See the Analytics deviations below and ADR-054.

Widgets are **movable but not resizable**: each kind has one well-chosen default size, and the owner can
reorder, hide and re-add widgets but never stretch them.

- **Sizes come from the widget, not the user.** Every widget declares one size on a 12-column grid:
  `s` (3 cols, one number or a ring), `m` (4 cols, small list or gauge), `l` (6 cols, chart with axes or a
  ranked table), `xl` (12 cols, time series or heatmap). Heights come from a 4-row step (`s`/`m` 1 step,
  `l` 2, `xl` 2), so the rows always line up and no widget ever has empty space or a scrollbar.
- **Defaults per tab** follow the `Analytics` board. Readers: the KPI strip `xl`, visitors per day `xl`,
  top content `l` and where readers come from `l`, how far people read `m`, when people read `m` and
  reading now `m`, newsletter `l` and likes and comments `l`. Server: health `xl`, response time `xl`
  (p50/p95/p99), requests per minute `l` and database `l`, CPU and load `m`, memory and swap `m` and
  disk `m`, containers `l` and running build `l`, live log `xl`.
- **Moving** is drag-and-drop (plus keyboard: focus a widget, then Alt+↑/↓) with a FLIP animation; the
  grid packs dense (`grid-auto-flow: dense`), so moving a widget never leaves a hole.
- **Persistence:** only the per-tab order and the hidden set, `{ tab: { order: WidgetId[], hidden: WidgetId[] } }`,
  in localStorage under a new key (the old `LAYOUT_KEY` grid layouts have a different shape and are
  simply no longer read). No coordinates or sizes are saved,
  so changing a widget's default size in code can't break a saved layout. "Reset layout" returns to the
  defaults.
- **Narrow screens:** below 1100px `l` and `xl` take the full row and `s`/`m` go two per row; below 640px
  everything is one column in the same order.
- **Implementation:** CSS grid plus a small drag hook, no layout library. `react-grid-layout` is removed.

### Editor: the split view becomes WYSIWYG

The split editor (source pane plus server-rendered preview, `splitDir` v/h in `EditorForm.tsx`) is
replaced by **one WYSIWYG canvas**. You write in the rendered post itself, using the post's own
typography, callouts, asides, code blocks and side notes, so a separate preview pane has no job left.

- **Gone:** the preview pane, the v/h split toggle and its `editorSplitDir` localStorage key, and the
  preview show/hide state.
- **Kept, as a toggle rather than a pane:** a Markdown source view (`Visual / Markdown`, ⌘⇧M) for raw
  edits. It's one surface at a time and round-trips through the same document model
  (`DOCUMENT-GRAMMAR.md`).
- **Diagnostics run locally:** the WASM build of the renderer (next section) re-parses on every change
  and feeds the Checks tab (`RightPanel.tsx`): broken directives, missing alt text, dead links.
  No server round trip.
- **Exact check:** "Preview as published" in the publish menu opens the real post route in a new tab
  (draft-token URL, the same mechanism as review links in §5).
- Text-flow blocks (paragraph, headings, lists, quote, callout, aside) are native TipTap nodes styled
  with the public `.prose` classes. Structured directive blocks (cards, matrix, diagrams, tabs, timeline
  and the like) are atom NodeViews. Each shows the WASM renderer's HTML for that block, plus an inline form
  for its arguments, so their markup exists only in Rust.

### Rendering, parsing and search (one implementation of each)

Audit, 2026-11-01:
- **Backend: well structured.** `infra/directive` is a recursive-descent line scanner that never fails
  and returns diagnostics with line numbers. `directive/args.rs` is a small grammar for argument lines.
  The backend uses no `regex` crate.
- **Frontend: the problem.** It re-parses the same grammar with regexes in `lib/directives.ts`,
  `components/editor/markdownDirectives.ts` and `lib/editorDiagnostics.ts` (headings, asides, callouts,
  fences and links by line regex).
- **Highlighting is duplicated:** the editor uses lowlight, the site uses syntect.
- **Inline math** is found by scanning rendered `innerHTML` for `$` in `DocInteractive.tsx`.

Decisions:

1. **One renderer, compiled twice.** Move `infra/render.rs`, `infra/directive/` and the `Renderer` port's
   types into a `render` crate. This is the first step of the planned workspace split, and the crate has
   no IO. The API links it natively; the admin editor loads it as WASM (`wasm-bindgen`, loaded lazily on
   `/admin/edit*` only). Delete the frontend parsers listed above, and the editor's lowlight: code blocks
   take syntect's classed spans from the WASM build, so the editor and the site highlight identically.
   *Built differently (ADR-059): syntect in WASM measured about 20× slower than lowlight per keystroke,
   so the editor keeps lowlight and the module ships without syntect; the raw ABI replaces wasm-bindgen.*
   Wikilink targets come in as data (`LinkTargets`, fetched once per editor session), exactly as the
   API passes them today.
2. **WASM only where it's faster.** Measured with comrak 0.54 + syntect 5.3 (pure-Rust `fancy-regex`),
   `opt-level = "s"`, LTO:
   - Size: 867 KB gzip, 711 KB brotli.
   - Startup: instantiate 2 ms; the first render loads the syntax set in 47 ms.
   - Warm render of a 40-section document: 0.47 ms p50 in WASM against 0.37 ms native.
   - A single request to the live server took about 450 ms from India.

   So in the editor, rendering locally beats any server call by roughly 300 to 1000 times once loaded.
   Public pages get **no** WASM: they are server-rendered HTML already, and 870 KB more would only slow
   readers down. Build switches: `syntect` with `default-fancy`, `comrak` with `default-features = false`,
   `two-face` with its fancy-regex feature instead of `syntect-onig`. The native API build may keep onig
   if it's measurably faster, but both builds must load the same syntax set.
3. **Keep comrak.**
   - It's CommonMark + GFM with a mutable AST. The renderer relies on the AST to resolve wikilinks and
     collect text, and comrak's CommonMark output gives the Markdown toggle a real round trip.
   - pulldown-cmark is faster and smaller but streams events: there's no AST to rewrite and no
     CommonMark writer. markdown-rs is slower.
   - Rendering costs under 0.4 ms per document, so speed isn't a reason to switch.
   - Turn on comrak's `math_dollars` extension so the renderer marks inline and display math, and
     `DocInteractive.tsx` only typesets elements that are already marked. The `innerHTML` regex goes.
   - If the CRDT block model in `DOCUMENT-GRAMMAR.md` becomes the storage format, comrak becomes the
     import/export codec (paste, Markdown toggle, feeds) rather than the parser of record.
4. **No tree-sitter.**
   - syntect + two-face covers every language we publish, at the quality a blog needs.
   - Tree-sitter grammars are C: they need a WASI or emscripten toolchain and add hundreds of KB per
     language to the WASM build. What they add, precise parse-based highlighting and symbol navigation,
     isn't on the roadmap.
   - Revisit only if code blocks get "go to definition" or similar.
5. **State machines, not stringly-typed state:**
   - ✅ **Document lifecycle** (done: `domain::Lifecycle`, migration 0019, ADR-051). Was: `Status` was `Draft | Published`, and scheduling hid in
     `metadata.scheduled_for`. Make it a domain type with explicit, tested transitions:
     `Draft → Scheduled(at) → Published`, `Scheduled → Draft`, `Published → Draft` (unpublish).
     Store `scheduled_for` as a column. The scheduler calls the transition; it doesn't run raw SQL
     updates.
   - **Subscriber lifecycle:** today `'pending'` and `'confirmed'` are strings in
     `infra/subscribers.rs`. Make it a domain enum
     `Pending → Confirmed → Unsubscribed (→ Pending on resubscribe)`, with the transitions in the domain.
   - **Outbox delivery:** `Pending → Sent | Failed(attempts)` with retry policy in one place.
   - **Frontend:** the editor's save state (`idle | dirty | saving | saved | conflict | error`), the
     publish modal and the ⌘K modes become discriminated unions driven by a reducer, replacing the
     separate booleans.
7. **Grammar checking inside blocks (harper) works from the real parse, not from guessed text.**
   - **Problem today.** The frontend extracts each directive's text with its regex parser
     (`lib/directives.ts` → `grammarMap.directiveProseText`), so nested `:::` fences and argument lines
     leak into the checked text. All directives are joined into one document, so sentence rules span
     unrelated fields. Short label fields get full-sentence rules, which are then suppressed by matching
     harper's message text with regexes (`isFragmentInappropriate`). Directive issues have no position,
     so they appear only in the sidebar. Probe on 2026-11-01 with harper-core 3: Markdown itself (links,
     URLs, code spans, emphasis) isn't the problem; the leaked directive syntax and the fragment rules
     are.
   - **Fix.** The grammar check moves next to the directive parser and runs in the same WASM module as
     the renderer (harper-core is pure Rust).
     - Text runs: walk `directive::parse` plus the comrak AST, and emit one text run per *field*: each
       quoted prose argument (from a per-directive argument schema that the renderer and checker share),
       and each body paragraph. Skip code, inline code, link URLs, raw HTML and wikilink targets (keep the
       display text). Each run carries its own offset map back to the source.
     - Rule profiles: each field is its own `Document`, linted with a profile. `prose` runs the full
       curated set; `label` turns off sentence-level rules by **rule name** in `LintGroup`'s config, not by
       message text.
     - Typed results: issues come back as `{ block path, field, span }`. Structured-block NodeViews
       underline them in the field itself, the same way paragraphs are underlined, and the sidebar lists
       them all.
   - **Deleted:** `grammarMap.directiveProseText`, `NON_PROSE_KEYS`, `isFragmentInappropriate` and its
     message regexes. `/admin/grammar-check` stays for prose until the WASM checker lands, then goes.
8. **Search: trigram where it fits, Postgres for the rest.**
   - **⌘K type-ahead runs client-side over a trigram inverted index.**
     - Corpus: titles, aliases, headings, tags and wiki pages, a few hundred entries and tens of KB,
       served once from `/api/search/index` with an ETag and rebuilt on publish.
     - Tokenizer: NFKD with diacritics stripped, lowercase, words padded.
     - Ranking: candidates from the postings ranked by Dice coefficient, plus a boost for prefix and
       whole-word matches, then a bounded edit-distance check that keeps typos like "concurency"
       matching.
     - Sub-millisecond per keystroke, no network. Plain TypeScript, so public readers don't download the
       WASM build.
   - **Full-text tier (server, debounced).**
     - Today `search_tsv` covers only title and summary, and `plainto_tsquery` has no prefix matching.
     - Index the body as well, weighted A (title), B (summary and headings), C (body). Use prefix
       queries (`term:*`) and `ts_headline` for snippets.
   - **pg_trgm** (GIN `gin_trgm_ops` on titles and aliases) for fuzzy lookups that run on the server:
     wikilink autocomplete in the editor, "did you mean" on 404, Library search.
   - **Meaning tier:** pgvector. ⌘K merges the three tiers with reciprocal rank fusion and labels each
     result's match kind (§5).
   - No Tantivy or Meilisearch: Postgres GIN already is an inverted index, and this corpus is tiny.
     The `SearchBackend` port keeps that door open.

### Recorded deviations from the boards

- **Post, reading pill:** starts closed on every screen (the board draws it open on desktop) and is 54 px, with 34 px
  tool buttons, where the board has 46 px and 30 px. Both at the owner's request: it should not open by itself and
  should be easier to hit. The contents rail and the phone "next part" bar leave 80 px under them instead of 72.

- **Header, `Aa`:** shown only on reading pages, where the reading pill it opens exists. The board shows it
  everywhere and links it to the Zen board.
- **Header, tier-two tabs:** only tabs whose page exists are shown (Home's five are built). Saved, Unread,
  Calendar, Media and the Analytics tabs other than Readers are added by the phase that builds
  those pages.
- **Header, phones (≤ 760 px):** built from the Mobile boards: one tier (logo, the page's name, search,
  mode) and the areas in a bottom dock. Two deviations: the logo stays on every page (Mobile2 drops it on
  some), and tier two stays as a sideways row of tabs where an area has more than one, because Discover,
  Topics and the admin sections (Series, Calendar, Comments, Author tools, each Settings page) are reached
  only from it. Home goes without, as on the board. The theme picker, feeds, `Aa`, Edit and Subscribe give
  way; Subscribe stays in the footer, `Aa` in the reading pill. Signed in, the avatar and New post stay.
- **Header, phone reading bar:** back returns to the previous page when it was on this site, else to the
  area's list. The middle opens the contents sheet, and share uses the system sheet where there is one
  (copying the link elsewhere). The dock gives way on reading pages and in the editor.
- **Dock:** the board's 22px bottom padding is `max(14px, env(safe-area-inset-bottom))`, so phones with a
  home indicator keep it clear and others don't carry the gap.
- **Graph, legend and controls:** the page/link count sits at the top of the legend rather than in the
  control bar. The bar centres in the free strip between the legend and the minimap, so at 1440 px with
  both panels open nothing overlaps (on the board they do).
- **Graph, phones:** the panels start closed and open one at a time; small screens hide the labels,
  clusters and reheat controls and the minimap. Below 600 px the modes sit over the canvas and the
  selected page is a bottom sheet, as on Mobile2. The sheet keeps the panel's full content (summary,
  topic mix, Similar by meaning, the connected list), scrolled, where the board shows its first block.
- **Library, Analytics and Discover, phones:** Mobile2 draws a shortened phone page for each: Library is
  the status chips, the ✦ card and the list; Analytics is four figures, Top today and the live log;
  Discover is the question, the view switch and the results. The built pages stack their full desktop
  content on a phone instead, so nothing is reachable only from a desk. Their phone headers follow the board.
- **Graph, "meaning":** draws the selected page's Discover neighbours. A graph-wide meaning layout needs
  the per-chunk embeddings (§5.6).
- **Shortcut sheet:** lists only shortcuts that work. "Reading a post" came with the post page (J/K, ⌘B,
  L, C, diagram stepping, H (highlight the selection). Editor shortcuts
  live in the editor (phase 4).

- **Login, left panel:** shows only public figures from `/api/status`: readers, subscribers, db latency
  and the build. The board shows draft counts, the next scheduled post and its title. Those are
  unpublished work and would be visible to anyone who opens the sign-in page, so they stay behind sign-in.
- **Login, preview chips:** the board's "Preview a state" row is a board tool, not part of the page.
- **Login, phones:** the left panel is hidden below 900 px; the form is the page.

- **Search, ✦ Ask:** shown only when signed in. The board shows it to everyone, but answering uses the owner's
  AI settings and admin endpoints, so a public reader would only find a dead scope.
- **Search, index contents:** the type-ahead matches titles and tags. The plan also listed aliases and
  headings; neither exists as data yet. Aliases come with the document record, and headings need the render
  to report them.
- **Search, "did you mean" on 404:** built with the Errors board (`GET /api/suggest`, `pg_trgm`).
- **Search, recent:** recent *searches*, as the board shows. The earlier recently-visited-pages list is gone.
- **Search, phones:** the preview pane and the key hints are hidden below 720 px; the palette fills the
  screen's width.
- **Search, meaning:** appears only when an embedding provider is configured. Not exercised locally, where none is.

- **Library, AI brief and plan card:** omitted. They need the AI writing features (phase 5); the aside keeps
  Up next.
- **Library, board columns:** Draft, Scheduled and Published, one per lifecycle state.
- **Library, bulk actions:** publish, schedule and unpublish. Tagging and moving between collections stay in
  the editor, where the fields live.
- **Library, rail:** Everything, Posts, Series, Wiki and Pages. There is no Projects collection (the owner
  dropped the Projects page). Media is not in the rail until there is a media library. Discussions and Site
  health are left out: comments move to GitHub, and health is Analytics → Server.
- **Library, Series:** the board draws only the rail card. The centre lists each series with its parts in order
  and the posts in no series, with an inline form for the series record (outcomes and completion sentence
  included); the boards have nowhere else to edit them.
- **Library, Read to end:** below the board's 840 px centre, Topic, then Updated, then Read to end are hidden in
  that order, so the title keeps room.
- **Library, Newsletter:** the last send shows delivered of emailed, not the board's open rate, which needs open
  tracking (a pixel) the site doesn't do.
- **Library, page size:** ten rows a page.
- **Library, first run:** the checklist leaves out the Discussions and Newsletter steps for the same reasons.
- **Library and Calendar, phones:** the rail and the aside stack above and below the table; the month grid
  keeps its seven columns but drops event titles below 640 px (the List view has them).
- **Calendar, drafts:** drafts have no due date, so they sit in a tray you drag from, not on days. There is no
  monthly goal; the tiles show this month, scheduled, drafts and the streak.
- **Errors, 503:** shown when the API is unreachable. The board's migration progress bar and "Status page"
  link are not built: the app has no maintenance state to read progress from.
- **Topic, "Start here":** the owner's picks (`topics.start_here`, migration 0029, edited in Settings → Topics),
  with the next unread one marked. Until a topic has picks it shows the topic's three earliest posts.
- **Topic, `/topics`:** not a page. The board always opens on a topic, so `/topics` sends readers to the
  biggest one, and an old `/tags/{tag}` link (now a redirect to `/topics?tag=`) to the topic with the most
  posts carrying that tag, with the tag selected. Tag selections live in the URL (`?tag=a&tag=b`).
- **Topic, "Follow":** Email goes to the footer's newsletter form on Home; per-topic subscriptions arrive with
  `subscriber_topics` (Settings). The feeds are real: `/topics/{key}.xml` and `.json`.
- **Topic, phones:** the board is drawn at 1440. Below 700 px the table drops its tags column.
- **Loading:** not a root `loading.tsx`. A root loading boundary makes Next stream every page, so a missing post would answer 200 instead of 404. It would also hold each first visit back for 300 ms. A public page that is slow to come after a press gets its skeleton from `AppChrome` (ADR 2026-12-23-nothing-waits-in-front-of-the-first-page).

- **Home, lead art:** drawn from the post's own data in the board's diagram form: the post's cover animation
  on top, then the post's code glyph (`metadata.glyph`), one chip per line, in the board's chip colours.
- **Home, series cards:** the boxes are part numbers coloured by this reader's progress (the board's first card)
  on every card; the caption is the parts' labels (`series_label`), with "part N" for a part without one.
- **Home, likes and comments:** the lead shows "♥ N · N comments". The board says "comments on GitHub"; comments
  stay on-site until the GitHub Discussions move (§5.3), so the words follow where they live.
- **Home, featured row:** with fewer than four pinned posts the side is filled with the newest unpinned posts,
  so the row never has a hole. The continue strip is hidden until the reader has started something.
- **Home, Built:** not shown. The owner removed the Projects page, so there is nothing for it to link to.
- **Offline:** lists the posts the service worker cached, marked "read" or "saved". The board's per-post
  percentage needs reader progress (phase 2 step 4), so it returns with that.
- **Newsletter links act as the page opens**, not on a second click: the board shows only the result. They
  run in the browser, so a scanner that fetches HTML alone changes nothing.
- **Empty states:** Search's is built. Each of the others is built by the thread that owns its page, from the Empty board. The first-run checklist (Library, phase 4), the home with no posts
  (Home), analytics before traffic (Analytics), the graph under three pages (Graph) and a series with no
  parts (Series) come with those pages. "Suggest it as a topic" has no backend and isn't shown.
- **Post, comments:** stay on the site's own comments (with the board's look) until the GitHub
  Discussions move (§5.3). So there is no "from GitHub Discussions · synced" line, no reply/upvote row,
  no AUTHOR badge, no "Comment on GitHub" or "Show all" button; the form posts here instead.
- **Post, end bar:** "Suggest an edit" waits for the same move (it has nowhere public to go yet). Share
  appears only where the browser has a share sheet; Copy link is always there.
- **Post, "Updated · diff":** not shown yet. The reader-side updated date is coming from the Wiki slice;
  a public diff of revisions is not planned.
- **Post, player:** the board's player also lights the lines of code that run in each step, and has a
  title. Neither is in the `:::diagram-sequence` grammar yet; both belong with the editor's grammar work.
  The speed chip (1×) is left out until there is more than one speed.
- **Post, series path:** a "planned" part needs the series record's status (§5.1); until then only
  published parts are listed.
- **Post, measure and rails:** the column's Standard width is the owner's `--read-w` (Settings → Appearance, 720 px by default against the board's 700); Narrow and Wide step 100 px under and 140 px over it. the rails are the site-wide `--rail-lw`/`--rail-rw` wide, and `html[data-post-rails]` sets which open first; the reader's toggles still work.
- **Post, standfirst:** the board's lede paragraph is the post's summary.
- **Post, phones:** below 1180 px the side rail gives way, below 900 px the contents rail too; the pill's
  Contents button (or the phone header's progress) then opens the Mobile board's contents sheet. Its grab
  bar is a button that closes it; the board's A−/A/A+ step the reading font size, and A resets it.
- **ReaderPlus, highlights:** the board doesn't say where "My highlights" lives; it is a panel on the reading
  pill (marker icon, "Highlights · H"), beside Aa. A highlight never spans two blocks; a selection that does
  gets no bubble. Highlights are per browser, as the board says ("it stays on your device"), so there is no
  sync and nothing reaches the server.
- **ReaderPlus, series completion:** the card shows on the series page (under the hero) and under the last
  part, once this reader has read every published part. "N minutes across N parts." is counted from the
  parts; the sentence after it ("You can now…") is the series' own `completion` field, since the outcome
  cards' labels don't read as a sentence. The chips are the parts' tags, and "Next:" is the next series in
  the list the reader hasn't finished. The board spins the whole medal; here only the ring turns, so the
  count stays upright. There is still no admin form for a series' metadata (outcomes, completion), so
  these are set in the database or the seed for now.
- **ReaderPlus, what changed:** the board shows only the reader side, so the author writes notes in the editor's
  History panel (live documents only), not on Update, which autosave would make a step on every save. The board's
  "thanks, mrkline" and "line 8" are just the author's words. "Updated" means: the reader read some of the page,
  and the newest note is later than their last progress and last look at the notes; it is worked out in the
  browser. The archive shows the badge in the list and the grid.
- **ReaderPlus, feeds:** the board draws a section, not a page or popover, so it is `/feeds`, opened by the
  header's feeds icon. The TIL row came with TILs. Left out for now: the "Email" chip (subscribing is the header's Subscribe button; a chip that only pointed at it would add nothing).
- **Extras, TIL:** the board draws only the list. A note opens at `/til/{slug}` as a bare article (title, day, body),
  and the Library gets a TIL collection so notes can be found and edited. The list's second line is the note's
  summary and topic, as the board's "--retries 2 · Rust" shows.
- **Extras, glossary:** the board draws the hovercard and describes an A–Z page. The page is `/glossary`, and the
  owner edits terms on `/admin/glossary` (no board, so it uses the comments page's frame and the kit's inputs). Only a
  term's first appearance in an article is dotted, so a term used often doesn't turn the prose into links.
- **Extras, newsletter archive:** it is `/newsletter`, reached from the feeds page. Each card says "1 post · N min
  read" (every email is one post); "61% opened" is left out because nothing tracks opens, and "2 TILs" comes with TILs.
- **Extras, take it with you:** the card sits under the series' parts. EPUB is built by the backend; PDF and Print
  are the same print view (`/series/{slug}/print`), which opens the print dialog, and the browser's Save as PDF makes
  the file (owner's choice, no PDF library). Left out: the board's "62 pages" (only a printer knows the page count)
  and side notes becoming footnotes.
- **Extras, hover previews:** links and wikilinks get the card. Footnotes keep the reading pill's Notes
  setting (Side, Hover, End), which already shows a footnote on hover, so they don't get a second card. The
  topic line shows the topic's key, as the topic chips do until the topic record lands.
- **Themes, Appearance popover:** the board's nine-card grid shows the families the owner lets readers pick
  (Settings → Appearance), so Default and Ayu appear beside the board's seven and any the owner turned off
  don't. The board's "Paper" is the `marginal` family. Light, dark and
  system are the header's button, not a row here (ADR 2026-12-24-one-mode-button): System follows the OS
  live, and picking a family keeps the mode. The board has no time-of-day mode, so that code is gone.
- **Themes, Motion:** both switches are the reader's own and are kept in this browser. "Animated accent
  words" starts at the owner's setting. "Reduce motion" does what the OS setting does, for readers whose OS
  isn't set.
- **Zen, page colour:** Night and Day are the reader's own theme family in that mode, not the board's fixed
  dark and light; Paper is the board's paper palette laid over the light variant. The override lives only
  while a reading page is open in zen, so it never follows the reader to another page. Until the reader
  picks one, the Page control shows the mode they are already in.
- **Zen, state:** zen stays the stored reading preference it already was (`focusMode`), so `Z`, the pill
  and the editor share it. Its effects are keyed on the zen bar (`:has(.zen-bar)`), so the stored switch
  changes nothing on pages without a reader. Esc closes an open panel first, then leaves zen.
- **Zen, panel:** the board's zen panel drops Font and Lines and adds Page, Focus paragraph and Hide
  images, so the panel swaps those rows while zen is on. Focus paragraph is on by default; the focused
  paragraph is the one crossing a line 42% down the viewport.
- **Zen, column:** centred with room for side notes beside it, as on the board. Outside zen the column
  keeps the Post board's place.
- **Discover, "Others asked":** built (migration 0033, ADR-061). It lists questions whose nearest page is
  this search's, so a page shows what was asked about it. A question appears once it was asked on two
  visitor-days, so one reader's one-off question is never published. The dot is accent for a question
  asked this week and dim for older ones; the board doesn't say what its two colours mean.
- **Discover, map:** blobs are the topics' patches (centre and spread of each topic's pages). The board's
  Topics / Clusters toggle is left out: the topics are the only grouping the data has, and a clustering
  layer would name groups nobody wrote. The control bar keeps "Hide read" and shows the page count and model.
- **Discover, reading path:** each step shows its reading time and whether the author or the rank ordered
  it, instead of the board's bare numbers. "Save as reading list" waits for saved lists (the Saved tab).
- **Discover, surprise:** the bridge joins pages with the reason for each hop ("links to", "shares tags
  with", "reads like"); the board's in-between words were concepts, which the corpus doesn't record.
- **Discover, passages:** "¶ n" is the passage's position in the page (chunk number), and "jump to
  passage" is a URL text fragment, so it lands on the passage where the browser supports it.
- **Discover, phones:** the rail, tiles and right panel are hidden; Surprise me is left off, as on the
  phone board.
- **Settings, AI features:** five switches, one per AI feature that exists (rewrite and friends,
  continue writing, Ask, matches by meaning, ask your analytics). The board's other six (summaries, alt
  text, links, weekly brief, translate, chat on every post) have no implementation, and a switch for
  nothing would be a stub. They join the list when built. "Allow on scheduled posts" is dropped for the
  same reason: nothing calls AI while publishing.
- **Settings, AI:** the model is a text field (the board draws a dropdown): providers add models faster
  than a fixed list would track. The embeddings panel gains its own key field, since Voyage and OpenAI
  embeddings need one. The stored-key note says "Stored on the server", not "encrypted": keys are not
  encrypted at rest. Ask is signed-in only today, so its tag says so instead of "public".
- **Settings, Topic colours:** moved from the AI section (where the board draws it) to Topics. The check
  is WCAG 3:1 (large text and UI) against every theme readers can pick, dark and light, because one fixed
  colour cannot reach 4.5:1 on both. A failing colour offers the nearest passing shade of the same hue.
  Clicking a topic opens the rest of its record: label, description, cover, and up to three start-here
  posts picked from the topic's published posts, in reading order.
- **Settings, Profile and SEO:** the canonical domain is read-only, because it is set at deploy time
  (`NEXT_PUBLIC_SITE_URL`); the logo, favicon, social links and passphrase panels stay, since the boards
  have nowhere else for them.
- **Settings, Layout:** the board's "Layout · page widths" panel is part of Appearance; it replaces the
  old per-browser width settings for every reader.
- **Settings, Analytics and comments:** the boards draw it only as a rail row. Its panel holds the comments
  switch and how analytics are kept (first party, masked addresses, 90 days); there is no GitHub
  Discussions integration to configure.
- **Email:** the light client's button text is white, not near-black (the board's pair is under 4:1).
  The Digest tab is built (ADR 109): the panel above the clients switches it on, picks weekly or monthly and
  shows the next send; the digest is rendered from real posts. Each email is shown in a light and a dark client;
  "Send test to me" goes to the `MAIL_FROM` address.
- **Analytics, widgets:** fixed where the board draws them, not movable (the board's own note; the
  "Analytics widget layout" plan above is superseded). Header tabs are Readers and Server only.
- **Analytics, newsletter:** shows emailed, delivered and waiting to confirm. The board's open rate needs
  open tracking (a pixel), which the site doesn't do; "Left" isn't shown because unsubscribing deletes the
  row (migration 0020), so there is nothing to count.
- **Analytics, server:** the board's "Containers on the VPS" is "The API process" (CPU, memory, threads,
  open files, uptime). Listing containers needs the Docker socket inside the API, which is root-equivalent
  access to the host, and the owner keeps it off. Slowest routes group by the raw request path,
  so `/api/posts/<slug>` rows are per post. "Last backup" isn't shown: backups run outside the app and
  report nothing to it.
- **Analytics, before traffic:** the Empty board's cell (three zero KPIs, "Copy post link"). "See a full
  example" isn't built; it would need fixture data inside the product.
- **Analytics, Ask:** answers from the Readers payload on the page. Not exercised locally (no AI key).
- **Notifications, summary:** new, scheduled and comments this week. The board's AI budget tile is left out
  until the AI spend is tracked; "awaiting reply" isn't counted because comments live on GitHub Discussions.
- **Notifications, links:** Calendar, Analytics and Settings.
- **Notifications, panel:** rendered into `body` rather than inside the header, because the header's own
  `backdrop-filter` would limit the panel's blur to the header strip.

- **Author tools, where it lives:** `/admin/tools`, a Library header tab ("Author tools") drawn on the
  Calendar's frame (crumb, title, Library link). The board is the cards alone.
- **Author tools, built in stages:** review links and writing goals first, then content health, then the
  social card, then import.
- **Author tools, document picker:** one "Working on" picker above the cards serves review links and the
  social card (the board shows each card already on a draft).
- **Author tools, social card:** a Quote field appears for the Quote layout (offered from the post's first
  blockquote), Diagram uses the post's cover and is disabled without one, and a Save button stores the card.
  "fits X / fits LinkedIn" check the shared title's length against where each cuts it (about 70 and 119
  characters); the image itself is always 1200×630, which both accept. The card is always drawn dark.
  Pages and wiki pages get no card.
- **Author tools, import:** the gist button opens an address field under the three buttons (the board shows
  no field); the notebook and Markdown buttons open a file picker. Errors show under the buttons. The toast
  names the source and the draft's title and leaves out counts that are zero; a notebook's figures are
  counted too. An import is always a new draft post beside anything with the same title (`-2`, `-3`…).
- **Author tools, content health:** rows appear only for problems found (with a line saying so when there
  are none) and each opens its list. Several orphans share one row ("N posts have no links in"); one orphan
  is named as on the board. "✦ suggest" lists posts that share a tag with the orphan rather than asking
  the AI. Under the rows, when links were last checked.
- **Author tools, review links:** a Draft picker above the link (the board shows one draft's link with no
  way to choose). Copy sits beside Revoke, and "Make link" replaces both when no link is open. The Expires
  and Readers-can choices make the next link; an open link keeps its own, and "new link with the settings
  below" makes another. The board's highlighted passage above the comment is the quote inside each
  comment card, since a comment may quote any passage. Reply opens an inline field; the owner's replies
  sit under the comment they answer.
- **Author tools, review page (`/r/{token}`):** not on any board. It is the Post board's reading column
  (title, topic, minutes, body) with a comment column; selecting a passage quotes it. A closed or unknown
  link shows the States board's centred card. Never indexed.
- **Author tools, writing goals:** a Goal − / + stepper under the strip; the board has no way to set the
  goal. Drafted weeks are weeks a post was saved while still a draft; "next slot" is the Calendar's top
  best slot moved to its next date, and is hidden until there are enough reads to suggest one.

- **Editor, built differently (ADR-064).** ⌘B is bold and ⌘I italic, the panels are ⌘\ and
  ⌥⌘\, and ⌘J is the assistant (2026-12-22; before that ⌘B toggled the left panel). Preview (⌘P) is the in-editor WASM render,
  not the public route. The Document tab also carries tags, cover, glyph, wiki book and parent, CTF and
  SEO fields, which the board leaves out but documents need. The Markdown view edits the body only; the
  fields stay in the panels. The table has row and column buttons instead of edge handles, and no
  "Matrix style". Directive blocks edit their source in the Block tab; structured forms per directive
  follow with the grammar work. Live and scheduled documents save only on ⌘S or Publish, never on autosave.
- **Editor on a phone (Mobile board, third phone).** Built as drawn: top bar and a toolbar above the keyboard.
  The board has no way to open the side panels there, so on a phone the editor is for writing; documents are
  switched from the Library.
- **Editor, left out.** Presence avatars (one author), the GitHub Discussion toggle, the callout's
  "Starts collapsed" and "Show icon", "Link to block ⌘⇧L", the `@ post` trigger (`[[` covers it) and the
  subscriber count in the Publish dialog. The Media library deletes the selected asset rather than
  "Delete N unused". The board's Portfolio insert group went with the projects removal (ADR-052).

## 5. Backend work

1. **Series record.** Table `series (id, slug, name, description, status)`, `documents.series_id` +
   `series_part`; migrate from `metadata.series`. (Same as `BLOG-PAGES-PLAN.md`.)
2. **`/blog` → `/writing`.** Frontend route rename; `308` redirects for `/blog/*` in Caddy and Next; sitemap,
   feeds and `publicDocPath()` updated. Open decision, see README.
3. **Comments → GitHub Discussions** as planned in `BLOG-PAGES-PLAN.md` §2g; the `comments` table is dropped
   only after the import is checked.
4. **Read depth.** Extend `/api/analytics/collect` with a max-scroll bucket (25/50/75/100) per view; add
   `page_views.depth`; aggregate for the read-through widget. No cookies, same as today.
5. **Latency.** Percentiles from `request_logs` (already has duration) per minute and per route, for the
   Server tab's latency widget.
6. **Discover passages.** `document_embeddings` is per document today; passages need per-chunk rows
   (`document_chunks` with paragraph index). The map view needs a 2-D projection computed at reindex time.
7. **Review links.** `review_links (token, document_id, expires_at, can_comment)` and
   `review_comments (link_id, anchor, body, author_name)`; public route `/r/{token}`.
8. **Notifications.** New `kind`s: `comment`, `review_comment`, `reindex_failed`, `budget`, `scheduled`,
   `newsletter_sent`; produced from the outbox.
9. **Email templates.** New-post and confirm emails as responsive HTML (light and dark) with
   `List-Unsubscribe` headers; per-topic subscriptions are a new `subscribers.topics` column.
10. **Content health.** Outbox job: external link checker, crate-version scan of code blocks, orphan pages
    from `document_links`.
11. **AI settings.** Per-feature switches and a monthly cap in `site_settings`; enforce the cap server-side
    in `/admin/ai/*`.
12. **Search match kind.** `/api/search` returns `match: title | text | meaning` per hit.
13. **Feeds.** `/topics/{topic}.xml`, `/series/{slug}.xml`, `/til.xml`.
14. **Social cards.** OG image route per document (title, topic colour), cached.
15. **Topic record.** The Writing, Topic and Home boards give each topic a label and a description,
    so `topic_colors (key, color)` becomes `topics (key, label, color, description)`, edited in
    Settings → Topics.

Each schema change updates `docs/ARCHITECTURE.md`'s ER diagram in the same change (CLAUDE.md).

---

## 6. Removals

Each phase deletes what it replaces (§1, "Replace, don't accumulate"). Check with `grep` that nothing
still imports a removed module before you close the phase.

| Phase | Delete |
|---|---|
| 1 | The old header markup in `Nav.tsx` and the nav-chrome rules it used, and any `components/navbar/*` widget the new header absorbs (the theme picker and appearance menu merge into one); the old `Footer.tsx` markup and its styles; unused theme/accent fallbacks in the tests. |
| 2 | Old page shells and list/grid components that the new boards replace (`WritingIndex.tsx`, `ArticleTable.tsx`, `ViewToggle.tsx` where superseded); the `/blog` route code (a redirect stays). |
| 3 | The old graph page layout and Discover rail components once the full-bleed versions ship. |
| 4 | `AnalyticsDashboard.tsx`, `react-grid-layout` (package and CSS) and its saved layouts; the split editor's preview pane, `splitDir`/`editorSplitDir`, `showPreview` state and styles; the frontend directive/markdown regex parsers (`lib/directives.ts` parsing, `markdownDirectives.ts`, `lib/editorDiagnostics.ts`) and `lowlight` once the WASM renderer lands; the `innerHTML` math scan in `DocInteractive.tsx`; `/admin/series` and `/admin/wiki` pages (redirect to Library); old admin settings page shells. |
| 5 | Each feature PR removes whatever stand-in it replaces. |

Removed outright, not migrated:

- `react-grid-layout` and free resizing (widgets have fixed default sizes but stay movable, see §4);
  the HTTP-methods, new-vs-returning, countries/devices and separate disk/network widgets.
- `/admin/series`, `/admin/wiki` (folded into Library, URLs redirect); `/admin/comments` (after the GitHub move).
- Header widgets (clock, pomodoro, countdown) move to off-by-default settings, not deleted.
- About, Now and Uses pages are out of the design.

---

## 7. Build order

| Phase | Scope | Done when |
|---|---|---|
| 1. Foundation | Tokens, base, theme attributes + picker, header, footer, fonts, motion | Every existing page renders in the new chrome in all themes; no visual regressions in content. |
| 2. Reading | Home, Writing, Post (incl. player, side notes, pill), Topic, Series, Wiki, errors | Public site fully on the new design; `/blog` redirects. |
| 3. Explore | Graph, Discover (document-level first), ⌘K | Graph full-bleed; Discover passages behind a flag until §5.6 lands. |
| 4. Admin | Login, Library, Editor chrome, Calendar, Analytics, Settings, Notifications | Owner can do everything from the new admin; old admin routes redirect. |
| 5. New features | Reader features, author tools, extras, email templates | One feature per PR, each with its backend piece. |

---

## 8. Testing

- **Vitest** for pure logic: archive grouping, calendar month builder, read-depth bucketing, search match kind,
  theme attribute resolution.
- **Integration** (`testcontainers`, once wired): series migration, review links, read-depth aggregation.
- **Visual:** headless checks need a production build (`next dev` doesn't hydrate under headless Chrome).
  Compare each page with its board in dark and light at 1440 and 390 wide.
- `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test` before each backend PR (CLAUDE.md).
- **Clean-code gate, every PR, both apps:**
  - No unused exports, components, SCSS selectors, routes, handlers or `#[allow(dead_code)]`.
  - No commented-out code and no TODOs without a roadmap reference.
  - `npm run lint`, `npx tsc --noEmit` and `npm run build` on the frontend; clippy on the backend.
  - Self-review against CLAUDE.md's checklist before merging.

---

## 9. Open decisions

Listed in [`README.md`](README.md#open-questions-before-building): `/writing` rename, which new features ship,
read-depth beacon and public AI features. "Others asked" is public (decided 2026-11-01).
