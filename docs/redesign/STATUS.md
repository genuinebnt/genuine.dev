# Redesign status by board

Generated 2026-11-02 from `frontend/parity/baseline.txt` (the parity harness, `just parity`) and the board
inventory in this folder. Read it with [PROGRESS.md](PROGRESS.md) and `frontend/parity/screens.mjs`.

## How to read the numbers

- **Deviations** is the harness's count of class-level differences between a board and its app route at
  1440px, per theme (the baseline holds dark and light, so this is half the baseline lines). Zero is parity.
  It counts computed style, tags and classes the board has that the app lacks. It does not measure
  everything visible, and not every line is a bug: some classes are board-only scaffolding.
- **Missing classes** are board classes with no element in the app. Many of them (`.av .dot .logo .mk .bell
  .hd-vsep .hd-ring`) come from the Header board, so they repeat on every screen: the header is one shared
  fix, not twenty-four.
- Nothing here has been checked on production. The counts are from a local build of master plus PR #69.
- Library and Editor in CI show extra deviations that my local data does not; those are being settled.

## Screens scripted and compared (28 of 36 boards, re-measured after the harness matched renamed classes)

| Board | Route | Deviations (per theme) | Missing classes | Examples |
|---|---|---|---|---|
| Themes | popover on `/` + preview on Settings → Appearance | 168 | 19 | .ac-copper .acs .cb .cb-h .ed-pop .fn .k-com .k-fn |
| ReaderPlus |  | 165 | 61 | .add .ai-del .ai-ins .amb .badge-upd .c .cap .cb-cp |
| LibraryToday |  | 146 | 3 | .lt-g .lt-task .lt-views |
| Post | `/writing/[slug]` | 143 | 58 | .anc .au .avi .c .cap .cb .cb-cp .cb-h |
| EditorParts | editor dialogs | 129 | 33 | .ai-acts .ai-card .ar .bad .ck .drag .dside .ed-foot |
| Editor | `/admin/edit/[slug]` | 111 | 42 | .ai-acts .ai-card .ai-del .ai-ins .ask .badge .bell .chat |
| Community |  | 93 | 20 | .cm-b .cm-g .cm-tag .endbar .gb-list .gb-note .ghost .k-cap |
| Graph | `/graph` | 85 | 28 | .big .book .cap .dot .dt .gcanvas .gfloat .gfull |
| Calendar | `/admin/calendar` | 77 | 16 | .ai-acts .ai-card .bell .dot .drag .drop .due .g |
| Extras |  | 74 | 22 | .cap .cb .cb-h .eyebrow .fn .g .go .hc |
| Search | `⌘K overlay` | 57 | 18 | .behind .ct .hd-grp .hd-hint .hd-main .hd-pal .hd-prev .hd-sel |
| OpsExtras |  | 66 | 14 | .at-health-list .ax-leg .ax-st .e .ed-diag .exited .i .ox |
| Analytics | `/admin/analytics` | 65 | 43 | .ai-acts .ai-card .an-funnel .an-heat .ax-ax .ax-bar .ax-grid .ax-kpi |
| AuthorTools | `/admin/tools` | 65 | 40 | .act .at .avi .cap .chip .chips .e .ed-cm |
| Mobile | `/ at 390px` | 63 | 29 | .ai .ai-acts .ai-card .c .callout .ctitle .ed-caret .ed-sel |
| Main | `/` | 54 | 21 | .a .b .cur .done .f .g4 .ghost .hd-vsep |
| ContentTools |  | 51 | 17 | .bell .ct-grp .ct-idea .ct-pin .ct-red .ct-row .ct-tpl .ct2 |
| Mobile2 | `/graph at 390px` | 49 | 37 | .ai-acts .ai-card .ax-kpi .ax-live .ax-log .c .chip .chips |
| Library | `/admin` | 44 | 16 | .ai-acts .ai-card .an-dl .bad .bell .bulk .dis .h |
| Zen | `Z on a post` | 41 | 16 | .cap .cur .dim .fnref .lab .rdl-panel .rdl-row .rng |
| Status |  | 24 | 30 | .ax-ax .ax-dim .ax-grid .ax-kpi .ax-kpis .ax-leg .ax-mono .ax-st |
| SettingsMore | `/admin/settings/site` | 37 | 19 | .bell .chip .chips .dot .h .hd-ring .lab .lb |
| Topic | `/topics/rust` | 37 | 17 | .cap .done .hd-vsep .tp-acts .tp-body .tp-lay .tp-main .tp-no |
| Series | `/series` | 36 | 19 | .a .ar .body .bx .card .cur .d .dia |
| Featured |  | 31 | 21 | .bell .c .dot .fp2 .fpc .fpg .fpr .fps |
| Wiki | `/wiki/[book]/[slug]` | 35 | 18 | .cb .cb-cp .cb-h .dot .fn .g .hd-vsep .hl |
| Settings | `/admin/settings/ai` | 33 | 18 | .an-log .bell .cap .cr .dot .grow .hd-ring .hot |
| Writing | `/writing` | 26 | 13 | .badge-upd .chip .dot .frow .ghost .h .hd-vsep .selbtn |
| Security |  | 25 | 15 | .act .an-log .bell .btn .dot .hd-ring .hot .ly-dotp |
| Notifications | bell panel (signed in) | 25 | 9 | .bell .card .er .g3 .hd-ring .n .nt-behind .nt-stage |
| Errors | `404 page` | 24 | 17 | .acts .cd .code .dis .ef .eg .eyebrow .ghost |
| Login | `/admin/login` | 23 | 17 | .btn .chip .dot .ed-caret .eyebrow .focus .go .inp |
| Discover | `/discover` | 20 | 7 | .c .dot .hd-n .hd-vsep .inp .rdbar .t |
| States | `/offline` | 20 | 18 | .big .cap .draw .fr .g2 .ghost .inp .kt-row |
| Email | `/admin/settings/newsletter` | 15 | 11 | .av2 .client .cta .dim .em .foot .inbox .mail |
| Shortcuts | `? overlay` | 15 | 5 | .ghost .keys .ly-h1 .sk-stage .xs |
| WikiIndex | `/wiki` | 14 | 4 | .book .dot .hd-vsep .read |
| Navigation |  | 11 | 10 | .g .k-tip .keys .lb2 .nv-bar .nv-fr .nv-pal .nv-stage |

Total: 2231 deviations in dark across 38 boards (closest-element matching, 2026-11-02)

## Boards with no page of their own

| Board | Why | State |
|---|---|---|
| Index | board directory | not a product screen |
| Projects | removed by the owner (ADR-052) | n/a |
| Header, Footer | drawn on every screen | compared on every screen above; the shared header classes are the biggest repeated gap |
| Kit | component sheet | compared through the screens that use each component |
| Empty | empty states | not scripted; they only show on an empty site |
| EditorParts | dialogs inside the editor | scripted (`steps`: Insert, Link, Media, Publish, Shortcuts, New document); 197 deviations per theme |
| Extras | hover cards, runnable code in posts | **not compared**; runnable code is built, not yet compared |
| ReaderPlus | highlights, reader panels | **not compared** |

## Known gaps outside the numbers

- Post: meta row (icons, Narrow/Standard/Wide wrapping), lede and body sizes and greys, breadcrumb and tab row,
  TOC and meta column gaps. The rails, pill and wikilink title are fixed. The reading pill moved bottom-left
  on the owner's request (not what the board draws).
- Topic: Topics tab as a bordered pill with a count badge, Start-here short items with a NEXT row, per-topic
  chip colours, series row progress bar. Owned by a parallel thread.
- Home, Series, Errors and full-width layout: owned by parallel threads.
- Library board's Title column is 0px wide at 1440 in the board itself; a board bug, left as is.
- Feature work from the Extras line (what-changed, feeds, glossary, TIL, newsletter archive, EPUB/PDF,
  runnable code) is tracked in PROGRESS.md.

## Editor assistant tools (2026-12-21)

Built from `EditorAssist.dc.html` and checked by hand in a browser, not in the deviation numbers above (the cards
only exist after a tool runs a model, which the harness does not do).

| Part of the board | State |
|---|---|
| Tool results as cards in the AI tab (title lab, TL;DR, define, transition) | built |
| Code tools: error decoder, complexity note, command and regex explainers, types to diagram, version stamp | built, mocked model only |
| Checks: voice drift, whole-post style pass, "Fix N directives" with missing arguments | built; Checks layout matches the board's rows |
| Settings > AI "Drift from my voice" switch and the voice sample | built; the sample is stored in the browser |
| Claims and sources card; Check against my other posts card | built, checked with fakes and in a browser (claims); the second only in component tests, no live model judged |
| Checks group "Code blocks", line under each tested block, Test all blocks tool | built; checked in a browser against a stand-in runner, not a Docker sandbox; the fix card's Accept flow only in component tests |
| Inbox chips "contradiction" and "links" (board section 8) | not built: the inbox lists waiting agent tool calls and needs a post-publish producer |

## Coverage

See [COVERAGE.md](COVERAGE.md) for app surfaces without a board and board elements not built.

## Next

1. Fix the header classes once (removes the repeated missing classes everywhere).
2. Settle CI vs local data differences, then make the CI parity job blocking.
3. Burn down screen by screen, largest first: Editor, Calendar, Post, Library, Main, Search.
4. Script the five overlay boards.

## Themes board

Built: the popover (reader's, header) and the live sample post (owner's, Settings → Appearance, `ThemePreview`). No board
class is missing. What is left are first-element-wins matches: the app has earlier `.ly-pn`, `.sm` and `.ln` elements
than the preview's, and the renderer's code block differs from the board's `.cb` (a Post-board item). The board's
embedded header is not drawn in the preview. A reader's mode, theme and accent are kept in their browser.

SettingsMore draws one "Default theme" row. The owner asked for light and dark apart (2026-12-23), so the app has a row for each
mode instead, made of this board's theme cards and accent dots.

## Update: ReaderPlus and Extras (2026-11-02)

Both sheets now run against the post that carries change notes, and visit the pages and states that hold each
feature (hover card, `/til`, `/newsletter`, highlights panel, Listen, reading settings, `/changelog`, `/feeds`,
`/glossary`, `/writing`). Deviations per theme, dark / light, before and after:

| Board | Before | After |
|---|---|---|
| Extras | 74 / 74 | 63 / 59 |
| ReaderPlus | 165 / 165 | 162 / 164 |
| Post | 143 / 144 | 132 / 131 |

The count barely moves on ReaderPlus because the steps now reach states that were never compared, which adds
their deviations. Still open: the selection toolbar and note popover steps do not open in the harness (`.ed-bub`,
`.ed-pop`, `.note-pop`, `.sel-def` stay missing); the series pieces (`.upn`, `.pbar`, `.done`, `.medal`), the image
viewer (`.lbx`), ambient reading (`.amb`), Listen layout (`.ls*`) and `.lt-meta` are built under page-prefixed
names (`part-bar`, `sr-done`, `lb-*`) or need state the harness does not seed; the hover card step finds no link
to hover; `.out` needs a runnable block.

### Follow-up: harness reaches the selection toolbar, hover card, Run output (2026-11-02)

Deviations per theme (dark / light) from master before this change to after: Extras 63/59 → 69/67, ReaderPlus
162/164 → 197/199, Post 132/131 → 131/130. ReaderPlus and Extras rise because the harness now opens the
selection toolbar, note popover, "Show changes" diff, Listen panel and a Run output, none of which were compared
before; their style differences are real and now counted. Still missing in the app at this width: `.pbar`/`.nx`
(the slim next-part bar is phone-only and hidden at 1440), `.done`/`.medal` (shown only after the last part of a
series), `.lbx` (needs a click on a picture), `.mine` (needs three reads), `.sel-def` (needs a glossary term
selected), `.ls-say` (needs playback), `.info` (needs an unseen change); the hover card step is timing-sensitive.
