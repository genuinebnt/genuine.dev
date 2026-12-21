# Refresh boards (2026-12): phone and desktop upgrades

**Status:** boards approved by the owner on 2026-12-20 ("lets build and ensure 1-1 parity with mockup and no deviation"). The plan,
with every idea, the owner's review log (R1 to R39) and the reasons, is [REFRESH-PLAN.md](REFRESH-PLAN.md). This file is the build map.

Open `Refresh01-...` to `Refresh46-...` in a browser (they use `folio.css` and `refresh.css`, no server). The canvas copy is
<https://claude.ai/artifact/92VM7ao1FfRQuxPaijFcEH>.

## Rules for building from these boards

1. **Port the look, not the scaffolding.** These boards draw tiles with mock-only classes (`mx-`, `mx2-` to `mx11-`, `q###` for animated tiles). They are not product classes. Take
   the measurements, colours, type and motion from the tile and build with `k-*` kit classes and page-local classes; copy a tile's CSS when it is the design.
2. **Nothing deviates.** Same sizes, spacing, type, colour, copy and states as the tile, at the width the tile shows (390 phone, 1440 desktop unless the board says 1512 or 820).
   A tile marked "exists" is already on master: only the part named under it is new. If a tile cannot be built as drawn, ask in the project; do not improvise.
3. **Owner rule M260: big and bold.** Rank numbers 32 to 36 px mono 800 in the topic colour, titles 17 to 20 px sans 800, as drawn.
4. **Delete the old.** Code a board replaces is removed in the same change (project rule: no old styles survive).
5. **Motion is time-based** (60/120/144 Hz), transform and opacity only, and off under Reduce motion, as board 25 sets out.
6. **After building:** add a spec for the tile in `frontend/parity/refresh/specs.mjs`, run `npm run parity:tiles -- --only M###` (pixels, boxes, style and copy against the board) and `npm run review -- --target app --only <screen> --sizes 1440,820,390` (overlap, hit areas, padding, alignment, clipping). Attach the side-by-side images to the PR and fix every finding. How both work: `frontend/parity/refresh/README.md`.
7. Every container has loading, empty and error states (M156).

## Owner decisions that change a board

- Board 1 and 2: option **B (covers) with A's rank numbers 01 02 03** (R29).
- Board 11: **B, improved** (A is dropped; "B as drawn before" is kept only for comparison) (R31). Board 12: **today's series cards, improved** (R31).
- Board 7: option **1** ("Site" in the top bar) unless the owner says otherwise.
- Board 10 (floating assistant on phone) is **superseded by board 16 and the docked panel / sheet design** (R-no floating chat); build 16, not 10's floating launcher.
- 16 px fields on touch only.

## Boards, plan items, lanes

| Board | What | Plan items | Lane |
|---|---|---|---|
| 01, 02 | Home lower half, phone and desktop | M20, M259, M260 | A |
| 03 | Series card | M21 | A |
| 04 | One post card for Latest and /writing | M19, M45 | A |
| 05 | Reader on phone | M22, M23, M28 | B |
| 06 | Discover columns | M24 | C |
| 07 | Admin way back to the blog | M25 | C |
| 08 | Phone footer | M46 | C |
| 09 | Editor touch selection | M47 | D |
| 10 | Assistant on phone (floating launcher superseded by 16) | M15, M16, M54 | E |
| 11 | Articles on phone | M37, M38, M154 | A |
| 12 | Series on phone | M41, M42 | A |
| 13 | Library on phone | M52 | F |
| 14, 22, 25 | Motion boards | M60 to M72, M112 to M140, M163 to M174, M195 to M204 | each lane builds the motion of its own components; tokens in lane 0 |
| 15 | Reading and finding extras | M73 to M97 | B |
| 16 | Assistant without a floating window | M98 to M102 | E |
| 17 | One page frame | M103 to M106 | C |
| 18 | Home at 1512 | M105 | A |
| 19 | Graph at 1512 | M107 | C |
| 20 | Search with an Ask slot | M108 | C (layout only; AI last) |
| 21 | Editor side panel on phone | M110 | D |
| 23 | Library suggestion card | M141 | F |
| 24, 26 | Design, reading and admin ideas | M143 to M162, M176 to M194 | B (reading), A (lists), F (admin), C (shell) |
| 27 | Settings, generic components, live analytics | M205 to M245 | F |
| 28 | Agentic cards | M276 to M288 | E |
| 29 | Outside the box, configurability, Library area bar | M261 to M275, M289 to M298, M300 to M305, M319 | B (reader ones), A (Home builder, card style), F (settings), C (area bar) |
| 30 | Editor side panels | M306 to M318 | D |
| 31 | Areas never drawn: comments, TIL, guestbook, welcome email, 404, error, sign-in, status, Deploy/Backup/Security | M246 to M258 | F (after the owner's keep, change or drop) |
| 32 | Calendar extras: goal meter, week with hours, year view, ideas on the grid, feed, keyboard, phone agenda | M320 to M339 | C (Library area), after the owner's keep, change or drop; M320 and M322 first |
| 33 | More components and states: browser colour, back closes the top layer, landscape, tablet, pull to refresh, reading fonts, one selection menu, cite and copy Markdown, no one-word last lines, container cards, input keyboards, graph as list, date picker, health board, session and draft, same post elsewhere, cover focal point, instant actions | M340 to M358 | B (reader items), C (shell), D (editor), F (admin) |
| 37 | Explore round 2: Graph panel like Discover, Path mode, Reading path / Map / Surprise me without embeddings, phone dock, GPU nav scroll, resizable ⌘K | M409 to M416 | C |
| 39 | Ask answers with room to open: every Ask card keeps one size (question, two-line preview, Open); the full answer opens in the assistant dock (owner), an answer drawer (reader) or a bottom sheet (phone). The owner said yes on 2026-12-21; section 6 adds rich replies (Markdown, highlighted code, directives, M432 to M436). Built 2026-12-21 (ADR-193); search Ask slots (M108) and the parity tile specs are still to do. | M417 to M426 and M432 to M436 | E (owner slots), B (reader slots), C (⌘K and search slots) |
| 40 | Newsletter card only when it fits: shown only after a post is finished, never to a subscriber, hidden 30 days after Not now; the grey "Each email" box folded into the paragraph. **Built** (owner asked 2026-12-21) | M427 to M431 | Reader (`PostSubscribe`, `lib/subscribePrompt.ts`) |
| 42 | Small parts: left panel cards without the bar, Library status filter with counts, one stat strip, one topic pill, links shown only when they lead somewhere, topic row in search, one seen glyph, topic chip bar, small action button, status label, progress bar. Options drawn, owner picks per section | M446 to M457 | A (left cards, stats, topic pill, seen), F (Library filter, Settings cards, links), C (search); after the owner's keep, change or drop |
| 43 | Assistant in the public navbar: the existing ✦ button and docked panel for the signed-in owner when the assistant is on; phone options A (header, recommended) and B (bottom dock) | M458 to M463 | E (assistant), C (header); waits for the owner's keep or change on the phone option |
| 44 | A real Topics index (cards with colour, description, counts, top tags, read progress, latest post; sort in the address) and topics on a phone (chip row first, dates on one line). Built with the board (owner: finish the UI leftovers, 2026-12-21) | M464 to M469 | Lists (A), Reader |

Board 31 (2026-12-20) draws M246 to M258; lane F builds each tile after the owner answers keep, change or drop. Comments are switched off on master (native comments wait for Discussions), so M246 to M250 are built when they return.

## Lanes (each touches its own files, so they do not collide)

- **Lane 0, foundations (small, lands first).** Status label (READ / IN PROGRESS / NEW, M111), rank numbers (M259, M260), one focus ring (M161), tabular numbers (M149), motion tokens and the interruptible/one-moment rules (M170 to M174), EmptyState, IconButton, the ✦ agent mark and its five states (M276). Files: `styles/_kit.scss`, `_tokens.scss`, `_motion.scss`, `components/ui/*`.
- **Lane A, Home and lists.** Boards 1, 2, 3, 4, 11, 12, 18. Owner change 2026-12-21: Home's third column (board 18), Home's lower half (boards 1, 2 and 3 as they apply to Home) and the desktop Articles page of board 4 are not built; all keep the original layouts (see the notes on those boards). Board 3 still governs the /series page cards. Files: `components/home/*`, `components/writing/*`, `components/series/*`, `components/topic/*`, `styles/_home.scss _writing.scss _series.scss _series-tags.scss _content-lists.scss _topic.scss`.
- **Lane B, Reader.** Boards 5, 15, reading items of 24, 26, 29. Files: `components/post/*`, `components/header/ReaderBar.tsx`, `components/ReadingTools.tsx`, `lib/reading*`, `styles/_post.scss _reader.scss _reading-blocks.scss _reading-kit.scss _comfort.scss`.
- **Lane C, Shell and explore.** Boards 6, 7, 8, 17, 19, 20, the area bar in 29. Files: `components/header/*`, `components/navbar/*`, `components/footer/*`, `components/discover/*`, `components/graph/*`, `components/search/*`, `lib/navigation.ts`, `app/layout.tsx`, `styles/_header.scss _footer.scss _explore.scss _graph.scss _search.scss`, the page-frame settings in `app/admin/settings/appearance`.
- **Lane D, Editor.** Boards 9, 21, 30 and the Visual / Markdown switch fix (M299). Files: `components/editor/*`, `lib/editor/*`, `styles/_editor.scss _editor-inline.scss _editor-assistant.scss`.
- **Lane E, Assistant and agent cards.** Boards 10 (as superseded), 16, 28. Files: `components/admin/assistant/*`, `components/ai/*`, `components/companion/*`, `lib/agent/*`, `styles/_assistant.scss _companion.scss`.
- **Lane F, Admin.** Boards 13, 23, 27, settings and Home-builder config in 29, the unboarded areas. Files: `components/admin/library|analytics|settings|tools/*`, `app/admin/**`, `styles/_library.scss _analytics.scss _admin.scss _admin-settings.scss _settings.scss _notifications.scss`.

Lane 0 should merge first; the others rebase on it. Two lanes needing the same file (for example `_kit.scss`) add to separate sections and rebase often.
