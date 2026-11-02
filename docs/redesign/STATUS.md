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

## Screens scripted and compared (25 of 36 boards)

| Board | Route | Deviations (per theme) | Missing classes | Examples |
|---|---|---|---|---|
| Editor | `/admin/edit/[slug]` | 142 | 48 | .ai-acts .ai-card .ai-del .ai-ins .ask .av .badge .bell |
| Post | `/writing/[slug]` | 113 | 60 | .anc .au .av .avi .c .cap .cb .cb-cp |
| Calendar | `/admin/calendar` | 109 | 47 | .ai-acts .ai-card .av .bell .c-card .c-day .c-dd .c-dh |
| Library | `/admin` | 107 | 77 | .ai-acts .ai-card .an-dl .av .bad .bell .best .bulk |
| Main | `/` | 93 | 27 | .a .an-ax .av .b .cur .done .f .g4 |
| Search | `⌘K overlay` | 89 | 21 | .av .behind .ct .hd-grp .hd-hint .hd-main .hd-pal .hd-prev |
| Mobile2 | `/graph at 390px` | 66 | 42 | .ai-acts .ai-card .ax-kpi .ax-live .ax-log .c .chip .chips |
| Mobile | `/ at 390px` | 64 | 32 | .ai .ai-acts .ai-card .c .callout .ctitle .ed-caret .ed-sel |
| Zen | `Z on a post` | 63 | 15 | .cap .cur .dim .fnref .lab .rdl-panel .rdl-row .rng |
| AuthorTools | `/admin/tools` | 56 | 21 | .act .avi .chips .e .ed-cm .ed-diag .g2 .goal |
| Writing | `/writing` | 51 | 18 | .av .cap .chip .done .dot .ghost .h .hd-vsep |
| Graph | `/graph` | 47 | 22 | .av .big .book .dot .dt .gn .hd-n .hd-vsep |
| Series | `/series` | 45 | 24 | .a .ar .av .body .bx .card .cur .d |
| Discover | `/discover` | 44 | 20 | .an-ax .av .c .dot .hd-n .hd-vsep .hist .hit |
| Settings | `/admin/settings/ai` | 44 | 22 | .an-log .av .bell .cap .cr .dot .grow .hd-ring |
| Analytics | `/admin/analytics` | 35 | 14 | .av .bell .ch .hd-ring .logo .ly-kv .ly-pn .ly-pnh |
| States | `/offline` | 35 | 18 | .big .cap .draw .fr .g2 .ghost .inp .kt-row |
| Wiki | `/wiki/[book]/[slug]` | 35 | 22 | .av .cb .cb-cp .cb-h .dot .fn .g .hd-vsep |
| SettingsMore | `/admin/settings/site` | 34 | 23 | .av .bell .chip .chips .dot .h .hd-ring .lab |
| Topic | `/topics/rust` | 34 | 10 | .av .done .dot .h .hd-vsep .hot .logo .mk |
| Email | `/admin/settings/newsletter` | 29 | 11 | .av2 .client .cta .dim .em .foot .inbox .mail |
| Errors | `404 page` | 25 | 17 | .acts .cd .code .dis .ef .eg .eyebrow .ghost |
| Login | `/admin/login` | 25 | 19 | .btn .chip .dot .ed-caret .eyebrow .focus .go .inp |
| Shortcuts | `? overlay` | 21 | 6 | .ghost .keys .ly-h1 .sk-card .sk-stage .xs |
| WikiIndex | `/wiki` | 15 | 8 | .av .book .dot .hd-vsep .logo .mk .read .skip |

Total: 1422 deviations per theme across 25 boards. None is at zero yet.

## Boards with no page of their own

| Board | Why | State |
|---|---|---|
| Index | board directory | not a product screen |
| Projects | removed by the owner (ADR-052) | n/a |
| Header, Footer | drawn on every screen | compared on every screen above; the shared header classes are the biggest repeated gap |
| Kit | component sheet | compared through the screens that use each component |
| Empty | empty states | not scripted; they only show on an empty site |
| EditorParts | dialogs inside the editor | scripted in `screens.mjs` (`steps`: Insert, Link, Media, Publish, Shortcuts, New document); first numbers come with the next `just parity` run |
| Notifications | bell panel | **not compared** |
| Themes | header popover | **not compared** |
| Extras | hover cards, runnable code in posts | **not compared**; runnable code is not built (see PROGRESS.md) |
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
