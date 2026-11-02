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
| Themes | popover on `/` + preview on Settings → Appearance | 209 | 19 | .ac-copper .acs .cb .cb-h .ed-pop .fn .k-com .k-fn |
| EditorParts | editor dialogs | 197 | 34 | .ai-acts .ai-card .ar .bad .ck .drag .dside .ed-foot |
| ReaderPlus |  | 182 | 62 | .add .ai-del .ai-ins .amb .badge-upd .c .cap .cb-cp |
| LibraryToday |  | 151 | 3 | .lt-g .lt-task .lt-views |
| Editor | `/admin/edit/[slug]` | 150 | 48 | .ai-acts .ai-card .ai-del .ai-ins .ask .av .badge .bell |
| Post | `/writing/[slug]` | 140 | 59 | .anc .au .av .avi .c .cap .cb .cb-cp |
| Calendar | `/admin/calendar` | 110 | 20 | .av .bell .dot .drag .drop .due .g .glass |
| Community |  | 99 | 20 | .cm-b .cm-g .cm-tag .endbar .gb-list .gb-note .ghost .k-cap |
| Search | `⌘K overlay` | 89 | 21 | .av .behind .ct .hd-grp .hd-hint .hd-main .hd-pal .hd-prev |
| Main | `/` | 88 | 26 | .a .an-ax .av .b .cur .done .f .g4 |
| Extras |  | 82 | 22 | .cap .cb .cb-h .eyebrow .fn .g .go .hc |
| Mobile | `/ at 390px` | 68 | 31 | .ai .ai-acts .ai-card .c .callout .ctitle .ed-caret .ed-sel |
| Zen | `Z on a post` | 68 | 15 | .cap .cur .dim .fnref .lab .rdl-panel .rdl-row .rng |
| OpsExtras |  | 67 | 14 | .at-health-list .ax-leg .ax-st .e .ed-diag .exited .i .ox |
| Mobile2 | `/graph at 390px` | 66 | 42 | .ai-acts .ai-card .ax-kpi .ax-live .ax-log .c .chip .chips |
| Library | `/admin` | 63 | 28 | .ai-acts .ai-card .an-dl .av .bad .bell .bulk .dis |
| AuthorTools | `/admin/tools` | 57 | 16 | .act .avi .chips .e .ed-cm .ed-diag .i .ic |
| Writing | `/writing` | 49 | 15 | .av .chip .done .dot .ghost .h .hd-vsep .logo |
| Graph | `/graph` | 47 | 22 | .av .big .book .dot .dt .gn .hd-n .hd-vsep |
| Series | `/series` | 46 | 23 | .a .ar .av .body .bx .card .cur .d |
| Settings | `/admin/settings/ai` | 44 | 22 | .an-log .av .bell .cap .cr .dot .grow .hd-ring |
| Discover | `/discover` | 37 | 11 | .av .c .dot .hd-n .hd-vsep .inp .logo .mk |
| Featured |  | 37 | 21 | .bell .c .dot .fp2 .fpc .fpg .fpr .fps |
| Analytics | `/admin/analytics` | 35 | 14 | .av .bell .ch .hd-ring .logo .ly-kv .ly-pn .ly-pnh |
| States | `/offline` | 35 | 18 | .big .cap .draw .fr .g2 .ghost .inp .kt-row |
| Wiki | `/wiki/[book]/[slug]` | 35 | 22 | .av .cb .cb-cp .cb-h .dot .fn .g .hd-vsep |
| SettingsMore | `/admin/settings/site` | 34 | 23 | .av .bell .chip .chips .dot .h .hd-ring .lab |
| Topic | `/topics/rust` | 32 | 8 | .av .done .dot .h .hd-vsep .logo .mk .skip |
| Notifications | bell panel (signed in) | 31 | 9 | .bell .card .er .g3 .hd-ring .n .nt-behind .nt-stage |
| Email | `/admin/settings/newsletter` | 29 | 11 | .av2 .client .cta .dim .em .foot .inbox .mail |
| Errors | `404 page` | 25 | 17 | .acts .cd .code .dis .ef .eg .eyebrow .ghost |
| Login | `/admin/login` | 25 | 19 | .btn .chip .dot .ed-caret .eyebrow .focus .go .inp |
| Shortcuts | `? overlay` | 22 | 5 | .ghost .keys .ly-h1 .sk-stage .xs |
| WikiIndex | `/wiki` | 15 | 8 | .av .book .dot .hd-vsep .logo .mk .read .skip |
| Navigation |  | 11 | 10 | .g .k-tip .keys .lb2 .nv-bar .nv-fr .nv-pal .nv-stage |

Total: 2475 deviations in dark across 35 boards (closest-element matching). None is at zero yet.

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
embedded header is not drawn in the preview. Accent and mode stay session-scoped per the existing picker rules.
