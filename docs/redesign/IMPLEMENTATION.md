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
- **Ship in slices** that each leave the site working (§7). The old styles stay until a page is switched.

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
| editor (`.vs`, `.vtab`, `.tstrip`, `.ed-*`, `.ai-*`) | `_admin.scss`, `_editor-inline.scss` | |
| analytics (`.ax-*` from anneal, `.an-*`) | new `_analytics.scss` | Drop `react-grid-layout` styles. |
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
| ⌘K | `Search` | `CommandPalette.tsx`, `CommandPaletteAiChat.tsx` | Restyle; add scopes, match-kind labels, preview pane. |
| Keyboard shortcuts + `?` sheet | `Shortcuts` | `KeyboardShortcuts.tsx` | Add `G`-then-letter jumps, `T`, `Z`. |
| Reading pill | `Post`, `Zen` | `ReadingTools.tsx` | Restyle; add notes mode, ligature toggle; dock beside the rail when the rail is open. |
| Footer | `Footer` | `Footer.tsx` | Rebuild; newsletter form reuses `Subscribe.tsx` logic. |
| Admin entry from the site | `Header` | `EditButton.tsx` | Pencil + avatar when signed in; avatar opens Library/Analytics/Settings. |

---

## 4. Pages: board → route → what to reuse

| Board | Route | Reuse | New |
|---|---|---|---|
| `Main` | `/` | `HomePage.tsx`, `lib/homePage.ts` | Featured (admin-pinned) lead + three; continue-reading strip; animated covers; topic cards; year density. |
| `Writing` | `/writing` (was `/blog`) | `WritingIndex.tsx`, `PostRows.tsx`, `ArticleTable.tsx` | Rail; list / grid / timeline (timeline replaces the planned `/blog/archive`). |
| `Post` | `/writing/[slug]` | `DocArticle.tsx`, `ReadingTools.tsx`, `Reactions.tsx` | Player block, side notes, like (single kind), GitHub comments, collapsible rails. |
| `Series` | `/series`, `/series/[slug]` | `SeriesList.tsx`, `lib/series.ts` | One page with a rail; needs the series record (§5.1). |
| `Topic` | `/topics/[topic]` | `lib/topic.ts`, `/tags/*` | Tags become filters; `/tags/*` redirects. |
| `Wiki`, `WikiIndex` | `/wiki`, `/wiki/[book]/[slug]` | `WikiBookList.tsx`, `lib/wiki.ts` | Chapters inside the book card; centred article. |
| `Projects` | `/projects`, `/projects/[slug]` | `ProjectsShell.tsx`, `ProjectCard.tsx`, `lib/projects.ts` | Rail + case study. |
| `Graph` | `/graph` | `CorpusGraph.tsx` | Full-bleed canvas, floating panels, start/neighbours/path modes. |
| `Discover` | `/discover` | `DiscoverSourcePicker.tsx`, `DiscoverInternals.tsx` | Typed question, passages, map, surprise (§5.6). |
| `Zen`, `Themes` | (modes, not routes) | `ReadingTools.tsx`, theme libs | |
| `Errors`, `States`, `Empty` | `not-found.tsx`, `error.tsx`, `/offline`, newsletter routes | existing | 401/403/410/429/503 pages; first-run checklist. |
| `Login` | `/admin/login` | current page logic (attempts, show/hide) | Two-column layout. |
| `Library` | `/admin` | `adminDocs.ts`, `adminSeries.ts`, `adminWiki.ts`, `AdminGridCard.tsx` | One table/board for all kinds; bulk actions; replaces `/admin/series`, `/admin/wiki`. |
| `Calendar` | `/admin/calendar` | `scheduleDateTime.ts`, `PublishModal.tsx` | Month grid (anneal's calendar), drag to reschedule. |
| `Editor`, `EditorParts` | `/admin/edit/[slug]`, `/admin/new` | `EditorForm.tsx`, `components/editor/*` (TipTap) | Activity bar, collapsible panels, block NodeViews per `DOCUMENT-GRAMMAR.md`, AI surfaces. Keep TipTap. |
| `Analytics` | `/admin/settings/analytics` → `/admin/analytics` | `/admin/analytics*` APIs | Readers + Server (anneal's widgets); drop `AnalyticsDashboard.tsx` grid. |
| `Settings`, `SettingsMore` | `/admin/settings/*` | existing settings pages | Restyle into one rail page; AI feature switches + budget. |
| `Notifications` | panel from the header | `notifications` table, `/admin/notifications/ws` | Restyle; more kinds (§5.8). |
| `Email` | (templates) | `lettre` mailer | New HTML templates (§5.9). |
| `ReaderPlus`, `AuthorTools`, `Extras` | various | | New features; build after the core (§7, phase 5). |

---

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

Each schema change updates `docs/ARCHITECTURE.md`'s ER diagram in the same change (CLAUDE.md).

---

## 6. Removals

- `react-grid-layout` and the resizable analytics grid; the HTTP-methods, new-vs-returning,
  countries/devices and separate disk/network widgets.
- `/admin/series`, `/admin/wiki` (folded into Library); `/admin/comments` (after the GitHub move).
- Header widgets (clock, pomodoro, countdown) move to off-by-default settings, not deleted.
- About, Now and Uses pages are out of the design.

---

## 7. Build order

| Phase | Scope | Done when |
|---|---|---|
| 1. Foundation | Tokens, base, theme attributes + picker, header, footer, fonts, motion | Every existing page renders in the new chrome in all themes; no visual regressions in content. |
| 2. Reading | Home, Writing, Post (incl. player, side notes, pill), Topic, Series, Wiki, Projects, errors | Public site fully on the new design; `/blog` redirects. |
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

---

## 9. Open decisions

Listed in [`README.md`](README.md#open-questions-before-building): `/writing` rename, which new features ship,
read-depth beacon, public AI features, and whether "Others asked" is public.
