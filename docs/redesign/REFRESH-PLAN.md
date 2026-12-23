# Phone and desktop UI/UX plan

2026-12-20. Scope (you, 2026-12-20): phone **and** desktop, every screen, plus motion, extras and AI-backed UI.
Every item has a number (M1, M2 ...) so you can answer "M3 good, M7 change".

**Rules this plan follows.**
- You see mockups first. Nothing is built until you approve them.
- A screen with no board gets a section in `docs/redesign` first, and nothing is built from memory.
- Additive only: no data is dropped.
- Motion is time-based and off under Reduce motion.

**Where things are.**
- Mockups: the design canvas https://claude.ai/artifact/92VM7ao1FfRQuxPaijFcEH.
  - It has 8 boards so far plus an overview with the 12 desktop suggestions.
  - There is a static copy in `mockups/refresh.html`.
- Evidence:
  - Three reviews of prod on 2026-12-20: `reviews/reader.md` (R-1..R-13), `reviews/lists.md` (L-1..L-21) and `reviews/admin.md` (A-1..A-20), with their screenshots.
  - Your screenshots are in `owner-review/`.

**Legend.**
- **Board**: needs a board section or mockup you approve first.
- **No board**: a bug or logic fix that the boards already settle.
- **Canvas N**: drawn on canvas board N, waiting for your keep or change.
- **Backend**: needs server work too.

## Your review so far

| # | Screen | Your call | Plan item |
|---|---|---|---|
| R1 | Home at phone width (featured card, post cards, dock) | **Keep** | none |
| R2 | Home Latest list at phone width (screenshot is Home's Latest, `LatestPosts.tsx`) | **Change, wide layout too** | M19, canvas 4 |
| R3 | Home below the featured card | **Change: looks basic on phone and desktop** | M20, canvas 1 and 2 |
| R4 | Home Series cards | **Keep the idea, fix alignment and padding** | M21, canvas 3 |
| R5 | Long code lines drawn bigger on iPhone | **Bug, fixed in PR 244** (merged) | done |
| R6 | Post text ragged right edge | **Keep left aligned, smooth the edge** | M22, canvas 5 |
| R7 | Discover desktop: results column too narrow | **Change** | M24, canvas 6 |
| R8 | Admin on phone: no way back to the blog | **Bug** | M25, canvas 7 |
| R9 | Is the phone reader like popular readers? | Your question | M23, canvas 5 |
| R10 | Home Latest card and footer: "does this look off?" | Your question | M46, canvas 8 |
| R12 | Where are the content width settings, and do the Layout widths in Appearance do anything? | **Answered**: Index pages and rails work; Reading column is ignored above 1280 when both post rails show (bug). Readers also have Aa → Width. | M103, M104 |
| R13 | Home on a MacBook: does this page support full width? | **No**: Home has its own 1180 px column and ignores the setting (`owner-review/13-home-macbook-width.jpg`) | M105 |
| R14 | Article pages, pages with left/right panels and pages without panels all size differently (`owner-review/14-three-width-systems.jpg`) | **Change**: one page frame with three modes, all driven by Settings → Layout | M106 |
| R15 | Graph page on the MacBook: too cramped (`owner-review/15-graph-cramped.jpg`) | **Change** | M107 |
| R41 | "Anymore component updates for ui ux?" / "Anymore new not in plan?" | **Added** M340–M358 (board 33); owner: "Ya", keep all | M340–M358 |
| R40 | "Make calendar ui ux more impressive with features and all" | **Added** M320–M339 (board 32); M320 and M322 are board parity and are built first | M320–M339 |
| R39 | "Need any icons on that small 2nd nav?" | **Proposed**: icons only on the four tools, not on collections | M319 |
| R38 | "Editor left and right panel improvements" | **Added** M306–M318 (board 30) | M306–M318 |
| R37 | "Anything on this bar?" (Library area bar, MacBook) | **Added** M300–M305 | M300–M305 |
| R36 | "Visual and markdown switch overlaps" | **Bug**, P0, sent to the thread fixing plan bugs | M299 |
| R32–R35 | "What else, better changes in mobile and desktop and extra features? Think outside the box. And agentic design features throughout, in cards. And extra configurability" | **Added**, checked against master first | M261–M298 |
| R31 | "Series page old I like but make it better / Articles B but better" | **Decided**: Series keeps today's cards, improved (board 12); Articles takes B, improved, and A is dropped (board 11) | M37, M41 |
| R30 | "I prefer texts and items like that big and bold, fitting the theme" | **Rule** for every board: big, bold numbers, titles and labels | M260 |
| R29 | Board 1: "B but I like 01 02 etc in A. Where all can I add?" | **Decided**: B with A's numbers; boards 1 and 2 updated | M20, M259 |
| R28 | "Done? Any more suggestions?" | **Added** M246–M258 from areas not reviewed before (comments, TIL, guestbook, emails, error pages, sign-in, status, Deploy/Backup/Security); M189 exists | M246–M258 |
| R27 | "Look for any missing settings to add. Look for any components that can be improved if generic. Small and large, even in settings pages. Animations and movement in analytics pages, realtime" | **Added** M205–M245 (from master); also marked 14 earlier ideas that already exist | M205–M245 |
| R26 | "More" | **Added** M175–M204 | M175–M204 |
| R25 | "Suggest more UI/UX and design improvements plus animations, effects and motion improvements" | **Added** M143–M174, boards 24 and 25 to draw | M143–M174 |
| R24 | Editor: "UI bug, elements hidden and overlapped"; "+ and ⋮⋮ go away when I move to them"; then "look at all agentic UI components for padding, alignment and overlaps and fix" (`owner-review/24-*.jpg`) | **Fix now** in the thread "Fix padding and overlaps in AI components" | M142 |
| R23 | Library suggestion card: "This refresh is bad" | **Change** | M141 |
| R22 | "Small to large components" | **Added**: motion inventory per component size | M128–M140 |
| R21 | "Improvise and find places we can add motion" | **Added** M112–M127 | M112–M127 |
| R20 | "Animation where it says you finished the current article. Current one doesn't have any effects" | **Change** | M72 |
| R19 | "See the IN PROGRESS vs read indicator. I like the former" (`owner-review/19-status-labels.jpg`) | **Keep IN PROGRESS style**; read markers change to match | M111 |
| R18 | Possible iOS-like navbar effect? Then: "not translucency but the animation"; "hold the mouse or touch and drag while on navbar selection" | **Yes**: hold and drag the selection pill along the bar, solid colours | M109 |
| R17 | Every search supports AI features; build AI last, but design the UI layout for it now | **Decided** | M108 |
| R16 | "Looks like it's correct in Discover" | **Keep Discover**: Graph's left column copies Discover's (width, spacing, cards); Discover's column widths still follow Graph's panels (R7) | M107, M24 |
| R11 | /writing publish heatmap on phone looks poor; keep it, use the space for the agent, or both improved | **Change**. Proposal: both. An Ask bar at the top (M94); on phones the heatmap is one 26-week strip whose weeks filter the list; desktop keeps the grid with tap-to-filter and topic colours; stat tiles shrink to one line. Option B: Ask bar only, heatmap below the list. | M37, board 11 |

## Canvas boards waiting for you

| Board | What | Pick |
|---|---|---|
| 1 | Home lower half, phone: A Ranked, B Covers, C Your month | **Decided (R29): B, with A's 01 02 03 rank numbers** |
| 2 | The same three, desktop 1440 | follows 1 |
| 3 | Series card, layout fixed | keep or change |
| 4 | One post card for Home Latest and /writing, phone and desktop | keep or change |
| 5 | Reader on phone: calmer text, chrome hides on scroll, contents from the bar | keep or change |
| 6 | Discover desktop columns match Graph | keep or change |
| 7 | Admin way back: 1 "Site" in the top bar, 2 "Site" tab in the dock | 1 or 2 (I'd pick 1) |
| 8 | Phone footer, compact | keep or change |
| 11 | Articles on phone | **Decided (R31): B, improved** (redrawn) |
| 12 | Series on phone | **Decided (R31): today's cards, improved** (redrawn) |

**Next mockups** (drawn after this plan, as you asked):
- 9: the editor's touch selection (M47).
- 10: the assistant phone sheet (M15, M16, M54).
- 11: /writing top on phone (M37).
- 12: the series index on phone (M41).
- 13: Library on phone (M52).
- 14: a playable motion board (M60 to M72).
- 15: reading extras (M73 to M80).
- 16: the agent workflow without a floating chat, including ⌘K (M98 to M102).
- 17 onwards: Publish dialog (M48), Topics index (M43), editor at 820 (M50), AI-backed UI (M90 to M97).

## Step 0: measure before changing (1 PR, no UI change)

- **M0. Phone sweep script, committed** in `frontend/parity/`.
  - Covers every public and admin route at 375, 390, 430 and 820 px, in both themes, with touch emulation.
  - Reports:
    - overflow;
    - tap targets under 44 px, and hit areas clipped by an ancestor (R-7);
    - overlapping targets;
    - fields under 16 px;
    - anything under the dock or keyboard;
    - hover-only controls;
    - repeated words (copy check);
    - console errors.

## P0: bugs and breakages (no board needed, one or two PRs)

**Being built in the thread "Fix phone and reader bugs from plan"** (owner 2026-12-20: "give fixes to another agents"). Editor and assistant overlap bugs (M142) are in "Fix padding and overlaps in AI components". Two items wait for boards: **M53** and **M55** concern the floating assistant, which M99 retires (board 16, docked panel and phone sheet, board 10), so build them only as part of that design.

Layout and touch:
- **M1. Assistant sheet hides behind the keyboard.**
  - One shared `useVisualViewport` hook used by the editor, Search, the assistant sheet, toasts and the launcher (A-7). Delete the two copies that exist today.
- **M2. iOS zoom on field focus.** Decided (you): 16 px text in fields on touch only.
- **M3. Key hints on touch.**
  - One `KeyHint` element for every hint, both `<kbd>` and plain-text ones like "⌘↵ send", "esc stops" and "Accept · Tab" (A-17).
  - Hidden under `(hover: none)`.
  - An audit ratchet counts raw "⌘" in JSX.
- **M4. Tap targets by default.** The 44 px hit area applies to every button and link under a coarse pointer, with an opt-out for dense rows. This covers R-12, L-8 and A-18.
- **M5.** The assistant page height uses `--nav-h` and `--dock-h`, not `100dvh - 150px`.
- **M6.** Use `dvh`, not `100vh`, in five places.
- **M7.** Add `viewport-fit=cover`, so the safe-area paddings already written apply.
- **M26. `.k-seg` clips its own hit areas (R-7).** Sideways scrolling becomes opt-in (`.k-seg.scroll`), with `overscroll-behavior: contain` on both axes.

Reader:
- **M27. Progress says "100% · 0 min left" on load (R-1).**
  - Re-measure from a ResizeObserver on `#reading-target` and on `load`.
  - Return 0 while the target has no height.
  - Add a Vitest case.
- **M28. Phone type to the Mobile board (R-3).** 16 px body and a 28/1.08 title, as drawn. Any line-height change goes through M23.
- **M29. Contents sheet focus (R-6).**
  - Focus the current section on open and the trigger on close.
  - `aria-pressed` on A−/A/A+.
  - The trigger is named "Contents, 10% read, 22 min left".
- **M30. Invisible tab stops (R-9).** `a.anchor` gets `tabindex=-1 aria-hidden`, leaving one visible stop per heading.
- **M31. Stray progress dot at the left edge of admin pages (A-19).** Hide it at 0% and off reading pages.

Lists:
- **M32. "Start with … part 8" (L-17).** Inside a series, order by part number before date (`lib/topicPage.ts:141`).
- **M33. Most read uses classes that don't exist (L-5).** `stag`/`lift` become `k-stag`/`k-lift`.
- **M34. The filtered-empty message is 900 px below the field (L-13).** Add a live count next to the field until M37 lands.
- **M35.** Topic page dates don't wrap (`nowrap`), and series posts read "Part 1 · From source to tokens" (L-19).
- **M36. Wiki books (L-21).**
  - Page 1 is labelled "Overview".
  - "Clear search" goes in the empty state.
  - Rows are 44 px on touch.

Assistant and editor:
- **M53. The floating assistant sees the open draft (A-1, desktop D9).**
  - The editor registers draft, block and selection as context, shown as a removable chip.
  - Edits come back as the editor's rewrite card.
  - **Backend**: the route accepts the context.
- **M55. The phone sheet is a real modal (A-5, A-6).**
  - A scrim, tap outside or drag down to close, `role="dialog"` and focus kept inside.
  - Pin is hidden on phones.
  - No auto-focus on touch, so the keyboard waits for your tap.
- **M56. Focus after closing the panel (A-11).** Return focus to the new launcher or to the element that had it.
- **M57. Assistant page wayfinding (A-13).** The title reads "Assistant", with no Library tab lit.
- **M58. Transcript width on desktop (A-14, D11).** One 720 px column for the answers and the composer.
- **M59. Phone editor save state (A-12).**
  - Tapping the status shows why the save failed, with "Try again".
  - Close asks "Discard / Keep editing" while the draft is unsaved.
- **M18a. Phone width constant.** The assistant uses 640 and the dock uses 760 (A-8). Use one shared constant now; the full breakpoint pass is M18.
- **M299. The editor's Visual / Markdown switch overlaps (owner, 2026-12-20).** It sits in the open-documents strip (`WorkspaceChrome.tsx` `.lay`, `_editor.scss` `.ed-ws .lay`). Likely cause, not yet reproduced: `.lay` can shrink (no `flex: none`) while the `.k-seg` inside has `max-width: 100%` and scrolls, so with several tabs open or between 561 and 900 px the switch is squeezed and its buttons run into each other and the panel icons. Fix: the tab list shrinks and scrolls, the switch never does; check at 600, 768, 900 and 1280 with 1 and 6 tabs. On touch, the 44 px hit areas of the two buttons also overlap each other (invisible, but a tap near the middle can pick the wrong one).

## P1: per screen (board first)

### Reader (Post, Wiki, Series, Topic)
- **M8. Bottom floats vs the dock** (*verify* in M0).
- **M9. Touch path for hover-only controls** (anchors, code folds, rails). Board: "touch states" on the Mobile board.
- **M10. Edge fade on anything that scrolls sideways** (code, tables, diagrams, tab rows, chip rows). Board.
- **M22. Smoother right edge (R6, R-8).**
  - `hyphens: auto` on phones and 3 px chip side padding.
  - `box-decoration-break: clone`.
  - The renderer inserts `<wbr>` after `::`, `_`, `.` and `<` in chips over 16 characters.
  - Canvas 5.
- **M23. Phone reader like popular readers (R9, R-5, R-11).**
  - Near-white 18/1.6 text.
  - The top bar hides on scroll down.
  - Contents opens from the bar's label.
  - The floating tools button goes; its tools become labelled 44 px rows in the Contents sheet.
  - No line numbers on phones.
  - Canvas 5.
- **M61. A Wrap button on every code block, remembered (R-2, D2).**
  - Wrapped by default on phones.
  - Correction: readers have no wrap toggle today.
- **M62. Desktop body at 19 px, about 75 characters a line (R-4, D3).** Post board.
- **M63. The desktop header hides while you read and returns on scroll up (R-11, D4).**
- **M64. Code line numbers at full `--dim` contrast (R-10).**
- **M65. One type scale in posts (R-13).** 21 sizes, rounded.

### Home and lists
- **M19. One post card for Home Latest and /writing (R2, L-2, L-3).**
  - Topic dot, minutes and date, title, two-line summary, one progress bar and a read tick.
  - Chips and sort sit on one row with a fade.
  - The count goes in the heading.
  - Canvas 4.
- **M20. Home lower half (R3, L-5, L-6).** **Decided (R29): option B (covers) with A's big 01/02/03 rank numbers in the topic colour.** Options were A, B, C.
- **M260. Big and bold, in the theme** (owner R30). Numbers, titles and key labels are large and heavy: rank numbers 32–36 px mono 800 in the topic colour, card titles 17–20 px sans 800, stats and KPIs at display size. Small text stays for meta only. Applies to every board as it goes into docs/redesign (boards 1–2 already redrawn this way).
- **M259. Rank numbers wherever a list is a ranking** (R29: "where all can I add?"): Analytics Top content and Referrers, Library's most-read posts, Discover results (ranked by match), Graph "Where to start" picks, the footer's Popular list and the weekly digest email's most read. Not on lists that are only an order (series parts keep "Part 3"), so 01 always means rank. Section headings are `<h2>` with "All →" built in, and section gaps are 48/64 px. Canvas 1 and 2.
- **M21. Series card (R4, L-4).** Canvas 3.
- **M37. /writing on phone (L-10, L-12).**
  - Order: title with count, search, chip row, a Filters sheet, then the list.
  - Stats and the heatmap move below as "Your reading".
  - The eyebrow is dropped.
  - "Showing 1–10 of 23 · 3 pinned above".
  - Board 11.
  - **Decided (R31): option B, improved.** A (heatmap strip at the top) is dropped. B improved: big bold title with posts, read and reading time; search field with an "Ask later ✦" slot (M108); chips; sticky month headers; each row has the status label (READ, IN PROGRESS · 62% with a thin bar, NEW; M111) and big 17px titles (M260). The heatmap stays below the list as "Your reading".
- **M38. Phone table rows (L-11).**
  - A narrow row: state, title plus one meta line, minutes.
  - The save icon is at least 3:1 contrast.
- **M39. No repeated posts on Home (L-1).**
  - Latest leaves out the featured posts and becomes "More writing".
  - The footer's Latest block and the repeated headline go.
- **M40. Grids at 820 (L-7, L-14).** Card counts that fill the grid. The rail becomes the chip row at medium width.
- **M41. Series index on phone (L-15).** A list of series cards, and a tap opens the series. Board 12.
  - **Decided (R31): keep today's series cards, improved.** Mono titles with the status label (ONGOING / COMPLETE) above them; numbered part boxes aligned left; part names shown once, with planned parts dimmed and folded into "+3 planned"; the label and the bar always agree; the bar says what to do next: "Start · part 1", "Continue · part 2 · 40%" or "Caught up · 1 of 1 out ✓".
  - The series page: numbered parts (01 READ, 02 SOON), "+3 … planned" folded, and a "Notify me when part 2 is out" bar.
- **M42. "Planned" said once (L-16).**
  - The rail says "1 of 5 out".
  - Planned parts collapse into one dashed row with one "Notify me".
- **M43. A real Topics index (L-18).** Today `/topics` redirects to the first topic. Board.
- **M44. Topics on phone become one chip row with counts (L-8).**
- **M45. One post-title style and one summary style everywhere (L-9, D6).** Kit board type tokens.
- **M66. A different cover per post (D8).** Each post's own glyph or caption from its code, not one motif per topic. Pairs with M82.
- **M67. Wiki: drop the in-page switch, keep the header tabs (L-20).**

### Discover, footer
- **M111. One status label style everywhere** (your R19).
  - You prefer the series label (plain mono capitals in the state colour: COMPLETE, IN PROGRESS) over the post card's "✓ read" pill on the cover.
  - Post cards and rows use the same label: READ (green), IN PROGRESS with percent (accent, e.g. IN PROGRESS · 62%), NEW (blue) for unread posts newer than your last visit; nothing for plain unread.
  - It sits in the card's meta line, not over the cover image.
  - Same component for series (COMPLETE, IN PROGRESS, NOT STARTED), Library states (DRAFT, SCHEDULED, LIVE) and jobs (RUNNING, NEEDS YOU, DONE).
  - Boards 11, 12, 16 and 18 drew "✓ read"; they follow this style when they go into docs/redesign.
- **M24. Discover uses Graph's column sizes (R7, D5).** Canvas 6.
- **M107. Graph page breathes** (your R15, "too cramped").
  - Owner (R16): Discover's left column is right, so Graph's left column takes Discover's width, padding and card style; the two pages share one rail component.
  - What crowds it: the "Where to start" cards sit in a bordered box inside the left column (card in a card), so two borders and two paddings eat the width; titles wrap to two lines; the intro paragraph is five lines before the first pick; rows inside each card are tight.
  - The legend is a second bordered box inside the graph box, taking a column of the canvas.
  - Fix: drop the outer box (cards sit straight in the column, one border each), one-line intro with a "How it ranks" toggle, more space between cards and inside them, link count and read state on one line.
  - The legend becomes a small collapsible chip in the graph's corner, so the canvas gets the full width.
  - Left column follows the page frame (M106) so it widens on big screens instead of staying fixed.
  - Board: Graph at 1512 px, today vs proposed.
- **M103. The Reading column setting is honoured at every width** (found 2026-12-20, your question).
  - Settings → Appearance → Layout has Reading column set to 880 on prod.
  - But `.post-frame` is capped at 1360 px with fixed rails (236 + 268 + gaps), so the text stays 720 px at 1440 and 1920. Only at 1280 and below, with a rail hidden, does it reach 880.
  - Fix: the frame's max width is computed from `--read-w` plus the rails and gaps.
  - No board.
- **M105. Home follows the Index pages width** (your R13).
  - Home is the only page in its own fixed `.k-wrap` (1180 px), so "Index pages: full" never reaches it, and a MacBook shows wide empty margins.
  - Use the same page frame as the other lists.
  - At wide sizes the extra room holds more (a third column of featured picks, Most read and Series side by side), capped so lines stay readable.
  - Board: Home at 1512 px.
- **M106. One page frame for every page** (your R14; covers M103, M104, M105).
  - Today there are three separate width rules:
    - Articles: `.post-frame`, capped at 1360 with fixed 236/268 rails, so the Reading column setting is ignored above 1280 (M103).
    - Pages with panels (Writing, Wiki, Series, Library, Discover, Settings): `.ly-lay`, sized by the Left/Right rail sliders (360/320 on prod), with the centre taking whatever is left.
    - Pages without panels: Home in its own 1180 `.k-wrap` (M105); other index pages follow `--page-w-index`.
  - Fix: one frame component with three modes, all reading the same settings:
    - Read: centre = Reading column, rails = rail settings, frame width derived from those.
    - Panels: same rails, centre fills up to the Index pages width.
    - Plain: no rails, centre = Index pages width (full = edge to edge with a page gutter).
  - Every page picks a mode; no page keeps its own max-width. Delete `.k-wrap`'s width, the post-frame constants and the per-page clamps.
  - Settings → Layout gets a live preview of the three modes side by side.
  - Board: the three modes at 1512 px (your MacBook), plus the Settings preview.
- **M104. Discover rails and the Layout sliders.**
  - Discover's 360/320 come from the Left/Right rail settings (they also size Writing, Wiki, Series, Library and Settings). Graph uses its own clamp sizes.
  - Make Graph's clamp the default for the rails, with the sliders adjusting from there.
  - Show a small preview in Settings of which pages each slider changes.
  - Folds into M24.
- **M46. Phone footer, compact (R10).** Family links, sign-in, status, build, Top. Canvas 8.

### Editor
- **M11. One "Details" row opens a sheet, so the title is above the fold.** Board.
- **M12.** The 561–760 gap. Settled by M18.
- **M47. Touch selection (A-2).**
  - On touch, a compact "✦ Ask" chip sits below the selection, away from the iOS menu.
  - It opens a sheet with 44 px rows: Ask, Rewrite, Shorten, Expand, Fix tone, Make block.
  - Board 9.
- **M48. Publish dialog names its consequence (A-3, D10).**
  - The button reads "Publish and email 212 subscribers".
  - The email switch sits by the button.
  - Full-height sheet on phones.
  - Board.
- **M49. Rewrite and compose cards on phone (A-9).**
  - Full column width.
  - Accept · Reject · More in a 44 px bar pinned above the toolbar.
  - Announced to screen readers.
  - Board.
- **M50. Editor at 761–900 (A-16).** The panel pushes the canvas above about 760 px and overlays with a scrim below that. Board (no tablet board yet).
- **M51. Repeated words (A-20).**
  - No header crumb on editor routes.
  - One "New chat".
  - A standard undo arrow, plus Redo.
- **M110. The editor's side panel on phones** (from the writer-bundle thread, 2026-12-20).
  - Today the editor's side panel (AI tab, Checks tab, review chips, readers, metadata card, link suggestions) is not shown at all at phone width, so none of those cards can be used or checked at 390 px.
  - Proposal: a bar pinned above the keyboard toolbar with three buttons: ✦ AI, Checks (with a count), Details. Each opens the same panel as a sheet with the same tabs as desktop; half height by default, drag up to full.
  - Checks: tapping a check scrolls the text to it and leaves the sheet at half height so both show. Link suggestions and review chips sit in Checks with Accept/Reject rows 44 px tall.
  - Details holds the metadata card and readers (replaces M11's separate sheet, so there is one sheet, not two).
  - Same sheet component as the assistant sheet (M15, board 10) and touch selection (M47, board 9).
  - Board 21.

- **M142. Editor overlaps (bugs, being fixed in the thread "Fix padding and overlaps in AI components").**
  - Block gutter (+, ⋮⋮) disappears when the pointer crosses the 6 px gap between it and the column.
  - Ghost-text buttons (Accept · Tab, Next suggestion) are drawn over the next block instead of in the flow.
  - The selection bar opens on a selected block (diagram) and covers that block's own toolbar ("Edit source").
  - A 2-column table's cells don't line up row by row.
  - Plus the owner's sweep of every assistant component for overlaps, padding and alignment.
### Admin (Library, Analytics, Settings, Graph)
- **M141. Library suggestion card: the "refresh" control** (your R23, "this refresh is bad", `owner-review/23-library-refresh.jpg`).
  - Today: a violet band across the top holds nothing but a small cream "refresh" pill that reads like highlighted text, the suggestion sits in a second box inside the card (card in a card), and the "gap" tag floats on its own.
  - Proposed: one card, no empty band. Header row: "✦ Suggestion" label, the kind as a status label (GAP, M111), and a square ↻ icon button on the right with the tooltip "Show another suggestion" (icon-button rules: 32 px, visible focus, keyboard reachable).
  - Pressing it spins the ↻ while the next suggestion loads, then the text cross-fades in place at the same height (no jump). If there are no more: "That's all for now" in place of the text, and the button is hidden.
  - Actions stay on one row: "Start a draft" (primary) and "Not now".
  - Board: Library desktop card, today vs proposed (to draw).
- **M13. Settings phone picker.** The Mobile2 board exists; build it.
- **M14. Library, Analytics, Graph parity with Mobile2.**
- **M25. Way back to the site on phone (R8).** Canvas 7.
- **M52. Library on phone (A-4).**
  - A chip row ("All 57 · Drafts 6 · Scheduled 2"), a search field with typeahead under it (owner R40, 2026-12-20: "add"), the "This week" card, then the rows.
  - No 60vh rail, which also removes the scroll trap.
  - Board 13.

### Assistant (floating panel, page, editor tab)
- **M15. A sheet with a grab bar, dragging to 90%.** Board 10.
- **M16. Accept/Reject within thumb reach.** Board 10.
- **M17. The launcher is not over content** (*verify*).
- **M54. Header controls (A-10).**
  - On phones a grab bar replaces the grip, × replaces –, and Pin is hidden.
  - Everywhere: a clear History icon, a tooltip on every icon, and 44 px targets on touch.
  - Board.
- **M60. Docked panel on desktop (A-15).** The page makes room, as the board draws it.

## Motion (board 14, playable, all time-based, off under Reduce motion)

Builds on the existing kit (`docs/redesign/MOTION.md`).

- **M68.** The card title and cover glide into the post header on open (View Transitions).
- **M69.** The header slides away on scroll down and back on scroll up, in 180 ms (with M23 and M63).
- **M70.** The heading you land on from Contents gets an accent underline sweep.
- **M71.** Copy turns into a check that draws itself, and changes back after 1.2 s.
- **M72. "You finished it" moment** (expanded by owner R20: "animation where it says you finished the current article; the current one has no effect").
  - Today the end of a post shows the end bar with no motion at all.
  - When the last paragraph is read (not just scrolled past): the top reading line completes and fades; at the end bar a ring closes, a check draws inside it, and "Finished · 9 min" with the READ label (M111) fades up.
  - Then, 300 ms later, the next step slides up under it: the next part of the series (with its stepper moving one step, M75) or "Read next" picks.
  - Plays once per post per device; coming back to a finished post shows the finished state still, without motion. No confetti, nothing over the text. Reduce Motion: states appear without movement.
  - Board 14 tile M72.
  - **Changed 2026-12-22 (owner):** there is one finished component, the finished card (`ui/FinishedCard`, ReaderPlus `.done`). It is one line (smaller than the board, owner 2026-12-22). The end of every post draws it, so the "Finished · 9 min" row above is gone; the last part of a finished series draws the series version in the same place.
- **M73.** Changing the topic filter slides cards to their new places.
- **M74.** Most read bars grow in staggered, and reads count up (CountUp exists).
- **M75.** The series stepper fills step by step on first view, and the current step pings once.
- **M76.** The active dock pill slides between tabs.
- **M77.** Sheets follow your finger and snap with a spring, and the scrim follows the sheet's position.
- **M78.** Assistant proposals sweep in as a diff, and Accept folds the card into the text.
- **M79.** Publish turns into a progress ring, then a check.
- **M80.** Light/dark uses a circular reveal from the toggle.
- **More motion, found by walking every page** (owner R21: "improvise and find places we can add motion"). Same rules as M68–M80: time-based, transform/opacity/clip-path only, once where it is a "moment", never over text, Reduce Motion respected.
  - **M112. Card covers come alive on hover** (desktop): each cover's diagram plays a short loop of its own idea (queue nodes shift along, EXPLAIN bars grow, the lock box blinks LOCKED); stops on leave. Phones: plays once when the card first scrolls in.
  - **M113. Contents rail follows you**: the active-section marker slides along the rail as you scroll (scroll-driven), and the minutes-left count rolls down.
  - **M114. Home stats on first view**: numbers count up, the "You've read 12 of 26" ring fills to 46%; once per visit.
  - **M115. Headline "break." glitches once** on Home load: a 300 ms RGB split and offset on the accent word, then still. Fits the line; off with Reduce Motion.
  - **M116. Heatmap fills in** week by week on first view (left to right, 600 ms total); picking a week pulses it and the list re-flows (M73).
  - **M117. Graph pulses along links**: hovering a node or a "Where to start" pick lights its edges and sends a dot along each link to neighbours; picking a pick flies the camera to its node.
  - **M118. ⌘K grows out of the search field** (scale from its origin), results stagger in 20 ms apart, and the highlight slides between rows like the dock pill.
  - **M119. Undo toasts show time left**: a thin bar drains across the toast; hover or touch pauses it. Toasts stack and slide.
  - **M120. Jobs icon shows progress**: a ring around the header jobs icon fills as the job runs; the "needs you" badge pops once when a result is waiting.
  - **M121. Assistant streams calmly**: words fade in by phrase (not character), tool steps tick in one by one (M78 then shows the diff).
  - **M122. Code line jump**: following a link to a line scrolls there and flashes the line's background once; Wrap toggle animates the reflow.
  - **M123. Sidenotes pair up**: hovering a note number lights the note and the number together; on phones the note opens inline with a height animation.
  - **M124. Reactions and subscribe**: the heart pops and the count rolls to the next digit; Subscribe morphs into "Check your email" with an envelope tick.
  - **M125. Editor feedback**: "saved" dot pulses once per save; publish checks tick off one by one before the Publish ring (M79); the slash menu scales from the caret.
  - **M126. Route changes**: the page body cross-fades and rises 4 px in 160 ms while header and dock stay perfectly still (stable frame); list → post uses M68.
  - **M127. First load of lists**: cards rise 6 px and fade in, staggered 30 ms, only on first load, never on back navigation.
  - Board 14 tiles for M112–M121.
- **Motion inventory, small to large** (owner R22: "small to large components"). Every component gets a defined motion, so it is a system, not one-off effects. One token set: 120 ms (small), 180 ms (medium), 280 ms (large), springs for things you drag.
  - Small (120 ms):
    - **M128. Buttons** press to 97% and spring back; primary buttons show a brief inner highlight on release.
    - **M129. Toggles** (custom controls): the thumb springs across and the track colour follows the thumb.
    - **M130. Checkboxes** draw their tick; radio dots scale in from the centre.
    - **M131. Chips** (filters, topics): selecting fills from the tap point; removing (×) shrinks the chip and neighbours close the gap.
    - **M132. Inputs**: focus ring grows from 0 to 2 px; an error shakes once horizontally (4 px, 2 cycles), never loops.
    - **M133. Tooltips and kbd hints**: fade and rise 4 px after a 400 ms hover delay; leaving hides instantly.
    - **M134. Badges and counts**: new counts pop (scale 1.2 → 1); digits roll instead of jumping.
    - **M135. Tabs and segmented controls**: the underline or pill slides between options (shares M76/M109).
    - **M136. Sliders** (Layout, Aa width): the thumb grows while dragged; the value label follows the thumb.
  - Medium (180 ms):
    - **M137. Menus, selects, popovers** open from the control they belong to (transform-origin at the trigger) and close faster than they open.
    - **M138. Cards and rows**: hover lifts 2 px with a border brighten on desktop; press on touch dims briefly; nothing moves on phones while scrolling.
    - **M139. Accordions and "show more"**: height animates with content fading in after the box opens.
    - **M140. Skeleton to content**: content fades in over the skeleton in place, same size, no jump.
  - Large (280 ms, springs):
    - Sheets (M77), docked assistant panel slides in and the page column narrows with it (M98), page changes (M126), theme (M80), finished moment (M72).
  - Board 22: the inventory, small to large, playing.
- **M109. Press and drag the nav selection, iOS style** (owner R18).
  - Owner: "not translucency but the animation"; "if I hold the mouse or touch and drag while on navbar selection". So: the iOS tab bar gesture, solid colours, no glass.
  - Press and hold the active pill (or any tab) in a nav bar: the pill lifts (grows about 8%, soft shadow) and follows the finger or mouse along the bar.
  - The tab under it lights up as you pass; let go and the pill springs onto that tab and the page changes. Drag off the bar or press Esc to cancel and it springs back.
  - A plain tap still works as today; the drag only starts after a short hold or a sideways move.
  - Where: the phone dock, the desktop top nav (Articles, Series, Wiki, Explore), sub-navs (Featured, Latest, Continue reading, Topics) and segmented controls (Start, Looks like, Path; Aa width; Settings segments). One shared component, so they all behave alike.
  - Motion is time-based springs (same on 60/120/144 Hz); keyboard keeps arrow keys; Reduce Motion: the pill jumps without the lift.
  - Board 14 tile.

## Reading and finding extras (board 15)

Checked against master. Margin notes, the image lightbox, line links, the share sheet, print styles, the serif font, RSS feeds and reordering series parts **already exist** and are left out.

- **M81.** A "Continue reading" chip on Home that opens at the paragraph you left.
- **M82.** j/k and Enter move through lists on desktop.
- **M83.** Posts saved for offline reading on the phone (the service worker exists, so this extends it).
- **M84.** Time left per section in Contents.
- **M85.** "Copy link to this passage" on a selection (a text fragment), plus a quote card.
- **M86.** A sepia theme in the Aa menu.
- **M87.** 404 and empty pages offer search and close matches.
- **M88.** An inline subscribe at the end of a post, with a preview of the email.
- **M89.** ⌘K runs actions (New post in Rust, Publish, Open settings), not only search.

## Agent workflow without a floating chat window (you, 2026-12-20)

You said "no floating chat window for agent workflow, need to design it". My reading: the floating panel is retired, and the agent lives inside each page's workflow. **Board 16 first**, then the Agent board is updated.

- **M98. In place.**
  - An Ask bar on lists (M94), "✦ Ask" on an editor selection (M47), and Explain on code (M93).
  - Answers and proposals land where you are, as diffs, chips or result rows, not in a chat.
- **M99. Docked side panel on desktop.**
  - For longer back-and-forth with a draft or page: attached to the page, which makes room, and never floating over content.
  - On phones it is a full-height sheet.
  - This replaces the floating panel, so M15, M17, M54, M55 and M60 fold into this design.
- **M100. Jobs tray in the header.**
  - Runs in progress, results, and a "Needs you" count of proposals waiting (with M96).
  - Backend: a run status stream.
- **M101. The assistant page** stays as the full history, memory and settings.
- **M102. ⌘K has agent use cases** (you, 2026-12-20).
  - The first row is "Ask: …". A question is answered in the palette with sources, and can be opened in the docked panel.
    **Changed by the owner on 2026-12-22:** results come first and the assistant's rows never stand among them. ⇥ (on a phone, the ✦ Ask tab)
    goes to the assistant, asks what was typed, and lists the actions below.
  - Actions fit the page you are on:
    - post: Summarise, Check links, Suggest related;
    - editor: Rewrite selection, Draft intro, Turn into table;
    - Library: Find drafts about…, Schedule.
  - Agent actions ("New post about…", "Check all links", "What changed in analytics this week") come from the one action registry that the selection Ask and the editor also use (AGENT-PLAN 64.3).
  - Long runs hand off to the jobs tray (M100).
  - Backend: the registry exposes actions per page context.
- Retiring the floating panel deletes `FloatingAssistant`, its placement code and its styles once M98 to M100 ship (no old code left).

## AI-backed UI (needs backend too; not in the AI roadmap yet)

The AI roadmap (plan doc 7d9XSc7eVSWnNsPDcCxp3B) already covers:
- the Writer bundle, reader Companion and layered depth;
- "Ask about this code" for code projects;
- the review-waiting pass;
- the agent tools in AGENT-PLAN §61.

These are new:

- **M108. Every search field has an Ask slot** (owner R17: "every search supports AI features, but we keep AI for last; design the UI layout for it").
  - One search field component used everywhere: header ⌘K, Articles filter, Wiki, Series, Library, Discover, Graph "Find a page", Settings search, admin tables.
  - Layout reserved now: the results list has an "Ask" row at the top (✦, the query as a question, ↵), an answer area under it with sources as chips, and "Open in panel" to move it to the docked assistant (M98).
  - Plain words that read as filters ("rust under 10 min, unread") become filter chips (M94) in the same slot.
  - Until AI ships the slot is hidden and the field behaves as today (typeahead, no layout jump when the Ask row arrives later).
  - Build order: the layout and the component now with the UI work; the AI behind it last, after everything else.
  - Board 20.

- **M90. Alt text on upload.**
  - The assistant drafts alt text for images and diagrams, and you edit it in the editor.
  - Backend: a vision call on upload and a stored alt field.
- **M91. A cover per post.**
  - The assistant picks one of the 349 catalogue covers from the post's code and topic, and you confirm (feeds M66).
  - Backend: a cover-suggest tool and a stored choice.
- **M92. "Why this is related."**
  - One line per related post, written at publish and cached.
  - Shown at the end of the post and in "Keep reading".
  - Backend: a publish hook and a column.
- **M93. Explain this code, on any code block.**
  - Readers tap Explain on a line and get an answer grounded in the post.
  - Extends "Ask about this code" to every block.
  - Backend: the guest route scoped to a block.
- **M94. Plain-language filters.**
  - On /writing and Discover, "atomics under 10 min, unread" becomes visible, removable chips.
  - Backend: a parse-to-filters endpoint.
- **M95. Ask your analytics.** *Exists on master (`AskAnalytics` in the Readers view); drop.*
  - "Which posts lost readers this month?" is answered with a small chart and the rows.
  - Backend: an `analytics.query` tool.
- **M96. Background jobs tray.**
  - Assistant runs in progress (check all links, draft summaries), with progress and results.
  - Backend: a run status stream.
- **M97. Read in another language.**
  - Translated once, cached, and marked as machine-made.
  - Backend: a translations table and job.

## More design, UX and motion ideas (owner R25, 2026-12-20: "suggest more UI/UX and design improvements plus animations, effects and motion improvements")

Drawn on the canvas: board 24 (design and UX, M143–M162), board 25 (motion, M163–M174 and M195–M204), board 26 (M176–M194) and board 27 (Settings, generic parts and live analytics, M205–M245). Items marked as existing on master keep only the new part.

Design and UX, phone and desktop:
- **M143. Link previews.** Hover (desktop) or long-press (phone) on a link to another post shows a small card: title, topic, minutes and the status label (M111).
- **M144. Glossary terms.** *Exists on master (`GlossaryTerms.tsx`); only check it on phones (tap) and fold its style into M143's card.* The first use of a term that has a wiki page gets a dotted underline; hover or tap shows its one-line definition and "Open in wiki". Backend: a term index built from wiki titles.
- **M145. Back keeps your place.** *Scroll memory exists (`ScrollMemory.tsx`); new: filters and open sections kept, and the outline on the card you came from.* Returning from a post restores the list's scroll, filters and open sections, and the card you came from gets a brief outline.
- **M146. Series position in the sticky header** while reading: "Part 3 of 8" with a tiny stepper; tap opens the parts sheet.
- **M147. Focus reading.** F, or Aa → Focus, hides the header, rails and dock, leaving the text and a thin progress line. Esc leaves.
- **M148. Topic colour carries through a post** *(`PostTopicAccent.tsx` already tints the page; new: selection colour and the finish ring)*: the progress line, text selection colour, heading anchors and the finish ring (M72) use the topic's accent.
- **M149. Tabular numbers** wherever counts, minutes, dates or table numbers appear, so numbers keep their width when they change or count up.
- **M150. Dark mode care.** Photos and screenshots dimmed about 8% (full on hover or tap); diagrams with white backgrounds get a dark-safe version; raised surfaces are lighter, not shadowed.
- **M151. Images without a jump.** Every image reserves its box and shows a tiny blurred preview until it loads. Backend: store size and a 16 px preview at upload.
- **M152. Search shows why it matched.** Matched words are bold in titles and snippets; opening a result scrolls to that passage and highlights it once.
- **M153. Shortcut sheet.** *Exists (`?` in `KeyboardShortcuts.tsx`); new: only the shortcuts of the current page, and the same source as KeyHint.* "?" lists the keyboard shortcuts of the page you are on (desktop), from the same source as KeyHint (M3).
- **M154. Sticky month headers** on long lists (/writing, Library, Analytics): "December 2026 · 4 posts" stays at the top while its rows scroll.
- **M155. Swipe actions on phone rows.** Lists: Save or Mark read. Library: Schedule or Archive, with an Undo toast.
- **M156. Every admin container has loading, empty and error states** (Library, Analytics, Settings sections, Graph). Empty states say what to do, with one button ("No drafts yet · New post").
- **M157. Settings search** with deep links to each setting, a dot on anything changed from the default, and Reset per setting.
- **M158. Library rows** show a 30-day reads sparkline and when the post was last edited.
- **M159. Editor focus mode.** The current block stays at the same height on screen (typewriter) and the other blocks dim.
- **M160. Real links on every card.** Cards are anchors, so ⌘-click, middle-click, long-press "Open in new tab" and copy link work everywhere (audit for click-only cards).
- **M161. One focus ring**: 2 px accent with a 2 px offset on every control, keyboard only (`:focus-visible`), audited.
- **M162. Offline and slow network.** *`ConnectionBar` exists; new: the saved-posts line and the editor's queued saves.* A slim "You're offline · saved posts still work" bar (with M83), then "Back online" when it returns. The editor queues saves and says "Will save when online".

Motion and effects:
- **M163. Page loading line.** A 2 px accent line along the top when a page takes over 300 ms; no spinner over a page.
- **M164. Images open from where they are.** The lightbox zooms from the image's own place and size; on phones drag down to close, the backdrop fading as you drag.
- **M165. Diagrams draw themselves once.** When an SVG diagram first scrolls in, its lines draw over 600 ms and labels fade in after. Never on text or code.
- **M166. Heading anchors.** The "#" slides in on hover; copying shows the drawn check (M71).
- **M167. The header gets its border only when content slides under it** (scroll-linked), not a fixed line.
- **M168. Graph to post.** Opening a node grows it into the post header (View Transition); Back returns to the node.
- **M169. Dragging** a block in the editor or a series part: it lifts, a drop line shows where it lands, neighbours make room, and the list scrolls near the edges.

Motion system:
- **M170. Every animation can be interrupted**: sheets, menus, pills and toasts reverse from where they are, never restart or jump.
- **M171. One moment at a time.** A screen plays at most one "moment" (M72, M114, M115, M116) at once; staggers stop after 8 items and the rest appear together.
- **M172. Loops pause** when off screen or when the tab is hidden (cover loops M112, graph pulse M117, jobs ring M120).
- **M173. Motion is tested.** Playwright plays each motion at 60 and 120 Hz on a fixed clock and compares end states and durations. A "Slow motion ×5" switch in Settings → Comfort helps review.
- **M174. Motion tokens in one place**: durations, easings and springs as CSS variables plus one TS export; the audit ratchet counts raw ms values in SCSS.

### More (owner R26, 2026-12-20: "More")

Reading:
- **M175. Highlights.** *Exists (`lib/highlights.ts`, ReaderPlus board); drop unless the phone flow needs work.* Select text → Highlight; kept on the device, listed at the top of the post and in Saved.
- **M176. "Read first" chips** at the top of a post: the earlier posts or wiki pages it builds on, plus a level label.
- **M177. "Updated 3 Dec"** label on edited posts opens a short list of what changed.
- **M178. Code blocks**: file name tab, language label, +/− diff colours, and Copy leaves out `$` prompts and output lines (check master first).
- **M179. Tables on phones** keep the header row and first column fixed while you scroll sideways.
- **M180. Wide figures** (tables, diagrams) break out of the text column to the frame width on desktop. *(Dropped by the owner on 2026-12-22: it covered the side columns. See ADR 2026-12-22-wide-blocks-stay-in-column.)*
- **M181. Numbered figures** with captions; "Figure 3" in the text links to it and previews it on hover.
- **M182. Aa adds paragraph spacing** *(line spacing already exists in reading prefs)*, remembered per device.
- **M183. Typography polish**: balanced headings, no one-word last lines (`text-wrap: balance/pretty`), curly quotes and proper dashes from the renderer.
- **M184. Backlinks** *(exist on posts and wiki pages; drop)*: "Linked from" at the end of posts and wiki pages.

Finding:
- **M185. "Since your last visit"** strip on Home: new posts, updated posts, new wiki pages.
- **M186. Series timeline**: parts on one line with read states and total time left.
- **M187. ⌘K before you type** shows recently viewed and Continue reading.
- **M188. Share previews** *(exist: `app/social/[slug]`; drop)*: a social image per post from its cover and title (check master first).
- **M189. Newsletter page** shows the latest issue and an archive of past ones. *Exists (`NewsletterArchive`); drop.*
- **M190. Accessibility basics** *(skip link exists in the header; new: landmark audit and 200% check)*: a "Skip to content" link, landmarks, and pages that hold up at 200% text size.

Admin:
- **M191. Analytics chart** *(compare already exists; new: publish markers)* marks publish dates and can compare with the previous period.
- **M192. Library calendar** *(`PublishingCalendar` exists; new: drag to reschedule, if it isn't there)*: scheduled posts on a month grid; drag one to reschedule.
- **M193. Quick idea on phone** *(the Ideas lane exists; new: a one-tap capture on phones)*: one line saved as an idea in Library.
- **M194. Typed filters in Library search** (`status:draft topic:rust`) become chips, no AI needed.

Motion:
- **M195. Code walkthrough**: as you scroll through the prose steps, the matching code lines light up beside them.
- **M196. Step-through diagrams**: Back/Next animate a diagram's states (CAS steps, queue moves).
- **M197. Changing text size keeps your place**: the paragraph you are on stays put while the text reflows.
- **M198. Save** drops a ribbon in and the Saved count pops.
- **M199. The selection Ask chip** grows out of the end of the selection.
- **M200. Empty to first item**: the empty state shrinks away as the first row slides in.
- **M201. Graph legend hover** fades the other topics.
- **M202. Accent colour change** in Settings ripples across the preview.
- **M203. At the end of a post** the progress ring turns into a "Back to top" button.
- **M204. Contents sheet** items stagger in with the current section already marked.

## Settings, generic components and live analytics (owner R27, 2026-12-20)

Owner: "Look for any missing settings to add. Look for any components that can be improved if generic. Small and large, even in settings pages. Animations and movement in analytics pages, realtime." Read from master 0754e37.

**What Settings has today**: Profile and SEO, Appearance (theme, accents, fonts, Layout widths, rails), Navigation, Featured, Topics, Tags, Redirects, Sample content, Backup, AI, Newsletter, Publish, Deploy, Analytics and comments, Security. Readers already have reading prefs (width, size, font, line spacing, footnotes), comfort (zoom, high contrast, readable font), motion (accent words, reduce motion) and the focus timer.

Missing settings:
- **M205. Reading defaults for new readers**: text size, line spacing, footnote placement, code wrap and line numbers. You set the default; readers still override it in Aa.
- **M206. Motion**: site motion level (Full, Calm, Off), each "moment" on or off (finish M72, "break." M115, cover loops M112), and Slow motion ×5 for review (M173).
- **M207. Your account**: change password in the UI (today only `just prod-reset-password`), passkeys, and signed-in devices with "Sign out everywhere". Backend.
- **M208. Notifications for you**: which events reach you (new comment, new subscriber, a job needs you, deploy failed, error spike) and how (in the jobs tray, email, or the weekly digest).
- **M209. Time and dates**: site time zone (today only the newsletter has one), date style ("20 Dec 2026" or "2026-12-20") and week start, used by every date.
- **M210. Search**: what is searched (posts, wiki, TILs, glossary), synonyms ("pg" = Postgres) and pinned results for a query.
- **M211. Feeds**: full text or summary, how many items, and per-topic feeds on or off.
- **M212. Media**: largest image width, format and quality, strip photo location data, and "alt text needed before publish".
- **M213. Writing defaults**: default topic, a template for new posts, smart quotes, spellcheck language, autosave interval.
- **M214. Site notice**: a banner with an end date (for example "Moving servers tonight"), and read-only mode while a deploy runs.
- **M215. Analytics rules**: leave out your own visits, what counts as a read (scroll depth and seconds), live view on or off.
- **M216. Shortcuts**: single-key shortcuts on or off for readers (some type in the page), and a list of them.
- **M217. Export and reset**: download everything as one zip (today backup goes to GitHub only), and reset a section to its defaults.
- **M218. Settings history**: who or what changed each setting and when (you, or the assistant via the AI Changes rules), with Undo.

Generic components (found by counting repeats on master):
- **M219. SettingField.** 40 hand-built `k-fld` rows with label, help and input (77 raw inputs and buttons in Settings). One component: label, help, control, error, a "changed" dot, Reset and a link anchor (this powers M157's Settings search and M218's history).
- **M220. Test action.** AI has its own idle/testing/ok/failed "Test connection" code. Newsletter (send a test), Backup, Publish, Deploy and the Discussions token need the same thing. One button that shows the time taken and a plain reason when it fails.
- **M221. One list for Settings.** Tags, Redirects, Topics and the Security audit log each draw rows differently (`set-row`, `sec-row`, `ct-row`, `dg-row`). One list with search, sort, empty state, row actions, bulk select and inline edit.
- **M222. One confirm.** Tags has its own confirm step; Redirects uses `useConfirm`; Deploy has `DeployConfirm` with a passphrase. One dialog with three strengths (plain, type the name, passphrase) and buttons that name the action.
- **M223. Save bar.** When a panel has unsaved edits, a bar sticks to the bottom ("2 changes · Discard · Save", ⌘S), instead of a save button in each panel head.
- **M224. Settings loading.** No Settings panel has a skeleton today; each gets one in its own shape (no jump, M140).
- **M225. EmptyState.** Seven separate empty styles (`k-empty` 22 uses, `ax-empty` 13, plus `cm-`, `nt-`, `hm-`, `hl-`, `cp-`). One component: what's missing, why, and one button.
- **M226. IconButton.** Icon-only buttons (`hd-ib` and others) get one component with a required tooltip and a 44 px touch area (M4).
- **Small parts that don't exist as components yet:** **M227** StatusLabel (M111), **M228** KeyHint (M3), **M229** Chip with × (M131), **M230** CopyButton (one exists only inside the Publish dialog), **M231** Callout for info, warning and error notes, **M232** ProgressRing (finish ring, jobs ring, publish ring).
- **Large parts:** **M233** one Sheet for phones (contents, filters, assistant, editor panel, ⌘K), **M234** one Rail shared by Discover, Graph and Settings (M107), **M235** one chart kit: the Readers and Server views share `Kpi`, line, bar and heat parts with the same axes, tooltips and empty states.

Live analytics motion (Readers has a live socket for reading now, per-minute views and a feed; Readers refreshes every 30 s and Server every 15 s; today charts only animate on first load, and later updates jump):
- **M236. New feed entries slide in at the top** and older ones move down; a reader finishing a post shows a small drawn check (M72).
- **M237. Per-minute bars scroll**: each new minute slides in from the right and the window moves left, instead of redrawing.
- **M238. Numbers roll to new values** on every refresh (CountUp is used only on Visitors today), with a brief "+3" beside a KPI that rises.
- **M239. Charts extend, not redraw**: a new point grows the line at its right end; changing the range (7 d → 30 d) morphs the line between shapes.
- **M240. "Reading now" re-sorts smoothly**: pages slide to their new rank when counts change, and a count pulses once when it changes.
- **M241. The live dot beats on real events**: one pulse per message received, not a constant loop; it turns grey with "Reconnecting…" when the socket drops.
- **M242. Server health** changes colour with a cross-fade, and gauges (CPU, memory, disk) ease to the new value; a value that crosses a limit flashes its row once.
- **M243. Reading hours heatmap** highlights the current hour, and a new view brightens its cell briefly.
- **M244. Chart hover**: the crosshair glides between points and the tooltip follows without jitter; compare mode fades the previous period in, dashed.
- **M245. Updates wait while you hover**: no number or row moves while the pointer is over it, and the update applies when you leave (stable frame).
- All of these pause when the tab is hidden (M172) and follow Reduce motion.

## Areas not reviewed before (owner R28, 2026-12-20: "any more suggestions?")

**Drawn on board 31 (`Refresh31-Unboarded-areas.dc.html`), one tile per item below. Waiting for keep, change or drop.**

Read on master 0754e37. Already there and left alone: Wiki history, backlinks and prev/next across books; the newsletter archive (so **M189 exists**, drop it), per-topic subscriptions, digest and one-click unsubscribe; dark-mode emails; series as EPUB; the sign-in throttle; offline, gone, forbidden and slow-down pages; the admin notification hub (so M208 builds on it rather than starting fresh).

- **M246. Comments: replies one level deep**, with the reply under its parent and "Reply" on each comment. Backend: a parent column.
- **M247. Comments: Markdown with Preview**, so code in a comment renders like the post's code. Today it is a plain textarea.
- **M248. Comments: say when a comment waits for approval.** "Thanks, it shows once I've read it" in place, not a silent disappearance; the owner sees a count in the jobs tray (M100).
- **M249. Comments: loading and empty states** use the shared skeleton and EmptyState (M225) instead of "Loading comments…" text.
- **M250. Tell a commenter about a reply** (optional email, same double opt-in as the newsletter). Backend.
- **M251. TILs: topic chips and search**, with the shared search field (M108); and "Grew into a post →" when a TIL became a full post.
- **M252. Guestbook: your replies show under the note** they answer, so visitors see the conversation.
- **M253. Welcome email** after a subscriber confirms: three best posts and how often mail comes. Today only the confirmation and new-post emails exist.
- **M254. 404 offers close matches and search** (M87 confirmed missing: `not-found.tsx` has no search).
- **M255. Error page** says what failed, keeps a "Try again" and a link to /status, and reports the error id (ErrorReporter exists).
- **M256. Sign-in on phone**: 16 px fields, password manager friendly (`autocomplete`), show-password button, and passkeys (with M207).
- **M257. Status page** shows the last deploy, uptime for 30 days as a strip, and live health with the M241 beat.
- **M258. Deploy, Backup and Security screens** use the shared list (M221), Test action (M220) and confirm (M222); Deploy's log streams with auto-scroll that stops when you scroll up.

## Outside the box, agentic cards and more configurability (owner R32–R35, 2026-12-20)

Checked against master (44a6246) first. Already there, so not proposed again: install and offline (manifest, sw.js), native Share on posts, print styles, sidenotes and hover notes, series EPUB download, j/k keys, recent searches, series swipe, Library bulk actions, reading paths, Aa with font, width, spacing, page and notes. Agent pieces already in AGENT-PLAN and not repeated: insights surfaces (§38), presence banner and target ring in the editor (§32), "Ask the assistant" on rows, charts, blocks and fields, the action registry, Undo run and the What-changed list (§56), tier table and Auto-apply (§42).

### Outside the box (R32: "Think outside the box")
- **M261. Heading scrubber on phone.** Hold the right edge of a long post: a thumb appears and dragging shows the heading under your finger, like the date scrubber in Photos. Release to jump. Nothing like it on master.
- **M262. Stacked notes on desktop.** An internal link opens the post as a pane beside the one you are reading; panes stack left to right and the URL keeps the stack. Fits backlinks and the wiki. Phone keeps normal navigation.
- **M263. Symbol links across a series.** Hover or tap a code name (`Arena`, `evict()`) to see "defined in part 1" with that snippet. Built from the code blocks at render time.
- **M264. The figure follows the text.** When a paragraph says "Figure 2", the figure pins in the margin on desktop while you read it; on phone a small thumbnail sits by the reader bar.
- **M265. Comments on a paragraph.** A small count beside a paragraph opens its comments (a sheet on phone). The list at the end stays.
- **M266. A post's history, public.** Posts with "Updated" get a History slider: drag through revisions and the changed words light up.
- **M267. Quote cards.** Share a highlight as an image in the post's topic colour and cover art.
- **M268. Progress in the tab icon.** A ring on the favicon fills as you read, so a background tab shows where you were.
- **M269. Peek.** Long-press a card on phone, or press Space on a focused row on desktop: summary, minutes, read state, Save and Share, without leaving the list.
- **M270. Terminal mode in ⌘K.** Type `cd rust`, `ls series`, `open lru`: a playful way to move around a developer blog, on the same index as search.
- **M271. Web push, opt in.** Readers: a new post, or the next part of a series they follow. Owner: a new comment, a failed deploy. Nothing on master.
- **M272. Share into the site from iPhone.** The site becomes a share target, so a link shared from Safari lands in the Ideas lane with its title.
- **M273. Phone photos upload well.** Resize and convert HEIC to JPEG on the phone before upload.
- **M274. High contrast.** Honour `prefers-contrast` and `forced-colors`; master has neither.
- **M275. Code theme in Aa.** Readers pick a code colour theme; today code follows the site theme only.

### Agentic design in cards (R33 "agentic design features throughout", R34 "in cards")
One agent design language, used on every card, row, chip and tray.
- **M276. One agent mark with five states.** Idle ✦, thinking (a shimmer), working (a ring with the step count), needs you (an amber dot), done (a tick that fades). Time-based; under Reduce motion it is a still glyph with the state in words.
- **M277. "Working on this" on the item's own card.** Library, series and idea cards show a strip when a run is changing that item: "Tightening the intro · 2 of 5 · Stop". The §32 banner covers only the editor.
- **M278. One proposal card.** A small before and after, an effect line ("changes 3 posts, 1 published"), then Apply, Edit or Dismiss. Apply leaves Undo for 10 s.
- **M279. Review deck.** Many proposals become a stack. Phone: swipe right to apply, left to dismiss, up for later. Desktop: arrow keys. The count left sits on top.
- **M280. Flip for why.** "Why" on any insight or proposal flips the card to the facts it used (numbers, posts, links) and a link to the run.
- **M281. "Edited by the assistant" on cards.** After a run changes a post, its card says "✦ edited 2h ago · 3 changes", with a small diff on hover or long-press, and Undo.
- **M282. Ask inside a card.** A ✦ corner on hover (desktop) or long-press (phone) opens a one-line prompt in the card; the answer grows the card in place.
- **M283. Live cards on the admin home.** Pin any answer or saved question as a card ("Posts with broken links", "Drafts idle for 14 days", "Readers this week"). It refreshes on a schedule and says when it last ran. The admin home becomes a board you arrange.
- **M284. Ghost cards.** At the end of a list, a dashed card shows what the assistant would add: an idea in the Ideas lane, "Suggested part 3" in a series, a pick for Featured. Tap to make it real.
- **M285. Cost and time on action cards.** "About 20 s · about ₹1" before running, and the real figures after.
- **M286. An autonomy dial per card type.** Suggest, Ask me, or Do it (drafts only), shown on the card and tied to the tier table in Settings → AI.
- **M287. Reader cards that answer.** An "Ask this post" card at the end of a post, an "Ask this series" card on a series page (answers link to parts), and a "Make me a path" card on Discover.
- **M288. Hand-off card.** A running job shows with the same progress on phone and desktop; "Open on desktop" gives a link or QR code.

### Extra configurability (R35 "And extra configurability")
- **M289. Home builder.** Settings → Home lists the sections (hero, Latest, Series, Topics, Most read, Your month) to reorder, hide, and pick a card style for each (Covers, Ranked, Compact), with a live preview. Master has no Home layout settings.
- **M290. Card style per list.** /writing, topics, the series index and Library each pick a default card style; readers can switch between list and cards, remembered.
- **M291. Density.** Comfortable or Compact for lists, set apart for readers and for admin.
- **M292. Per-post overrides** in the inspector: layout mode (M106), contents on or off, comments on or off, cover style, the block at the end of the post, and leaving it out of Most read.
- **M293. Per-topic defaults.** Card style, cover motif and series order.
- **M294. Which ✦ actions each card shows,** and in what order, picked from the action registry per card type (post, idea, series, comment, chart).
- **M295. The admin home is saved per device,** because a phone wants fewer cards.
- **M296. Reading presets.** Save an Aa combination as a named preset ("Night code", "Long read") and switch in one tap.
- **M297. Words in one place.** Rename site words such as "Writing" or "TIL" once; nav, titles, breadcrumbs and emails all follow. Navigation labels are editable today, the rest are not.
- **M298. One features page.** Every optional feature (comments, guestbook, TIL, wiki, Ask, glossary, newsletter, code runner) with on or off and where it shows.

### The area bar under the header (R37: "Anything on this bar?", `owner-review/16-library-bar.jpg`)
The bar is the shared area sub-nav (`frontend/lib/navigation.ts`, `case "library"`): six collections with counts, then Calendar, Glossary, Guestbook and Author tools. On the MacBook, Guestbook is cut off and Author tools can't be seen at all.
- **M300. Nothing is ever cut off.** Items that don't fit go into a "More ▾" at the right end, which shows only while something is folded into it (owner 2026-12-21: no "More" with nothing inside), and the edge fades (M10). Phone: one chip row that scrolls, with the fade.
- **M301. Two groups.** Collections with their totals on the left. After a thin divider come the tools (Calendar, Glossary, Guestbook, Author tools), which show only what needs you: "Guestbook 2" in the accent means two notes are waiting. A tool with nothing waiting shows no number.
- **M302. Say "Library" once.** Today the crumb says "Library / Everything", the selected tab says "Everything" again, and the heading says "ADMIN / LIBRARY · The library." Keep the heading and let the bar show where you are. The crumb's second part goes.
- **M303. The selected tab matches the others.** Today it's a taller filled box with a white count, so the bar looks uneven. Use the same sliding pill as the main nav (M109): same height, the count keeps its style, and you can press and drag across.
- **M304. Live bar.** A count rolls when an item is added or removed (M238). A collection whose item the assistant is changing shows the small working ✦ (M276).
- **M305. Keys.** 1–6 jump between collections, and the tooltip shows the key.
- **M319. Icons only on the tools (owner asked, R39).** Collections keep plain text with counts: icons on all ten would widen a bar that already overflows, and the counts already mark them. Calendar, Glossary, Guestbook and Author tools each get a 14 px line icon in `--dim` before the label, which tells tools apart from collections at a glance. Under 1100 px the tools become icon-only buttons with a tooltip and a name for screen readers; the same icons appear in More ▾.
- The stray orange dot at the bar's left edge is P0 item M31, already with the bug thread.

### Editor side panels (R38: "Editor left and right panel improvements")
Checked on master first. The left panel (Explorer, Outline, Find, History) is picked from the activity bar. The right panel has Block, Document (8 folds), Checks with a count, ✦ AI and Tools. The grip already has double-click reset and arrow keys, and folds remember whether they are open. Already planned elsewhere, so not repeated here: section stats and go-to-heading in the Outline, compare any two revisions (IMPROVEMENT-PLAN §10f), pinned reference pane, reader reach in the outline (§10d), phone panels (M110), and 761–900 px (M50).
- **M306. Outline you can drag.** Drag a heading to move its whole section; collapse a section from the Outline; ⌥↑ and ⌥↓ move the current section.
- **M307. Explorer.** Recent and Pinned groups at the top. Each row gets the status label (DRAFT, SCHEDULED TUE, LIVE; M111), with words and last edit on hover. Drag a row onto the page to insert a link to it.
- **M308. History.** Name a version ("Before the rewrite"). ✦ marks revisions the assistant made. A scrubber previews the page as it was at that point.
- **M309. Find.** Results listed with their context and a count per section. "Replace all" shows the changes as a diff first.
- **M310. One header style for both panels.** Same height and tab style. The right panel gets the » collapse that only the left has. The inline violet on AI and Tools goes; the ✦ mark (M276) says what is AI.
- **M311. Tabs fit any width.** Under 300 px they become icons with tooltips and keys (⌘⌥1–5). Counts stay: Checks 3, AI 2 waiting.
- **M312. Document tab: "Ready to publish" on top.** What's missing (alt text, description, cover) as jump links, and one search across the eight folds.
- **M313. A closed panel leaves nothing.** The owner dropped the 36 px rail (2026-12-22): the writing area takes its room, and the right panel's toggle counts the open checks and waiting proposals.
- **M314. Widths snap and are remembered.** Snaps at 320, 420, 560 and 720 px. One width for every tab of the right panel, kept over a reload (changed 2026-12-22: per-tab widths made an expanded panel snap back on the next tab).
- **M315. Views can move sides.** Drag the Outline, Checks or AI tab to the other panel; it's remembered.
- **M316. From 900 to 1200 px, panels float over the page** instead of squeezing the column, and a click on the page closes them. Above 1200 they push as today.
- **M317. Agentic panels.** The AI tab shows proposals as cards with the deck (M278, M279). The Outline row of a section being changed shows the ✦ working ring (M277).
- **M318. Every tab has loading, empty and error states** (M156); empty says what to do next.

## Calendar extras (owner R40, 2026-12-20: "Make calendar ui ux more impressive with features and all")

**Drawn on board 32 (`Refresh32-Calendar-extras.dc.html`), one tile per item below. Owner answered "All" (2026-12-20): every item is kept and built in three PRs. Also from the owner the same night: the Calendar is full width (no 1360 px cap), now in `folio.css` and the app.**

**Status (2026-12-21):** built in PR 1 (#335): M320–M326, M332, full width. Built in PR 2: M327–M329, M333–M335. Built in PR 3: M321 (editor field), M330, M336–M339. Built in PR 4: M331, the private calendar feed. Every item on board 32 is built. Choices made while building: scheduling a post that fails its checks is never blocked, the Undo toast says what it still needs; the week's keys are Up/Down 15 minutes (Shift one hour) and Left/Right one day.

Read on master 3bbb9f2. The Calendar (`PublishingCalendar.tsx`, board `Calendar`) already has the summary tiles, month grid with best slots, drag to reschedule, the day card, drafts and ideas lanes, and Month, Week and List. Left alone. Two things the Calendar board draws are missing on master and are built first, as plain board parity: the **goal** in the first tile (M320) and **Plan the month** (M322). Everything else is new and not built until you answer.

- **M320. Goal meter and pace.** The first tile shows "3 of 3 posts planned" with one segment per post of the goal (green out, violet scheduled, empty still to plan), a tick for how far the month is, and a streak strip of twelve months. Behind pace turns the label amber. The goal and streak come from `/api/admin/writing/stats`; today the tile only counts posts.
- **M321. Draft due date** (board draws DRAFT DUE; no way to set it today). A "Due date" field on the day card and in the editor's Document tab. Stored in the post's metadata (`due`), so no migration. Due drafts show on their day, in the Drafts tile and as a pill in the rail.
- **M322. Plan the month** (board draws it). A rule, not a model: the freshest draft goes to the next open best slot; one tap schedules it, with Undo. Reworded by the assistant when it is switched on (✦).
- **M323. Year strip and Year view.** Twelve small bars by the month title (click to jump) and a Year view of twelve mini months with a dot per post.
- **M324. Topic filter and mix.** A chip row like Library's; other topics fade. A thin bar shows the month's topic mix.
- **M325. Ideas on the grid.** An idea with a target date shows on its day, dashed so it never reads as a plan. Drag to move; "Start draft" makes a post due that day.
- **M326. Quiet gaps.** A stretch of days longer than your usual gap gets one "9 days quiet · Fill with an idea" marker. Never in the past.
- **M327. Quick add on an empty day.** Click an empty day for a small menu: schedule a draft (typeahead), new idea, new post due that day.
- **M328. Dragging.** The target day shows the time it will get and its lift before you drop; after the drop an Undo toast stays for ten seconds.
- **M329. Week with hours.** Seven columns by hour (07 to 20), best-slot bands with their lift, posts as time blocks, the digest as a block, ideas and due drafts in an all-day row. Drag a block up or down to change the time; it snaps to 15 minutes.
- **M330. Newsletter on the calendar.** The digest day from Settings → Newsletter shows on the grid, and a ✉ marks posts that email subscribers.
- **M331. Calendar feed.** A private `.ics` link (long token) so your phone calendar shows scheduled, published and due dates. "New link" kills the old one. Backend: one route and a token setting.
- **M332. Keyboard.** The grid becomes a roving-focus grid: arrows move between days, PgUp/PgDn change month, . today, M W Y L switch view, I new idea. T and N already mean theme and new post site-wide, so the Calendar does not reuse them; `?` is the site's sheet with an "On the Calendar" group.
- **M333. Hover preview.** Cover, time, checks and reach for the post on a day, after 400 ms; never covers the day.
- **M334. Checks before it goes out.** A scheduled post that would fail its publish checks gets an amber flag on its day; dropping one on a day says so first.
- **M335. List with search.** Grouped by week, with the shared search field (typeahead) and Scheduled and Ideas chips.
- **M336. Phone.** Dots on the month with the day's agenda under it; the week as a day strip with hours. Drag is replaced by "Move to…" on the day card, because drag fights scrolling.
- **M337. Empty month.** A future month with nothing in it offers "Plan January" (same rule as M322) and "New idea".
- **M338. Spread a series.** From a series row or the day card: put the unfinished parts one per week on your best slot. Shows the plan first; one Undo reverts all.
- **M339. Push later ones back.** One action to move this and every later scheduled post by a day, a week or two weeks. Lists what moves first; Undo reverts.

## Components and states not in the plan yet (owner R41, 2026-12-20: "anymore component updates", "anymore new not in plan?")

Approved by the owner ("Ya", 2026-12-20): keep all. Drawn on board 33 (`Refresh33-More-components.dc.html`), one tile per item. Checked against the plan and against master first. Already on master and left out: read aloud, saved posts, Surprise me, pinch-zoom lightbox, read ahead (honours data saver), your reading time, the finish moment, part stepper, glossary peeks, symbol peeks, the note stack, reading presets, `hyphens: auto` on the body.

- **M340. Browser colour follows the page.** `theme-color` meta (and the PWA status bar) takes the page background, changes with light and dark and with Settings > Appearance, and goes to the topic accent only on a topic's own page. Today the iOS address bar stays one colour while the page changes under it. Master has no `theme-color`.
- **M341. Back closes the top layer.** A sheet, dialog, lightbox, ⌘K or the Contents sheet pushes one history entry; the phone back gesture closes it instead of leaving the page, and the ✕ pops the same entry. Today back leaves the page and the open sheet is lost.
- **M342. Phone in landscape.** At 844 × 390 the header slims to 36 px and hides while reading, content respects the left and right safe areas (notch), the reader keeps its measure, and sheets become side panels instead of covering the short screen. Nothing in the plan covers it.
- **M343. Tablet is its own tier (768–1100).** Two cards per row, side panels open over the page from the two icons at the end of the sub bar, 18 px reader body, hover and touch both work (`pointer` and `hover` queries, not width). Board 33 shows Home at 820.
- **M344. Pull to refresh, only on live lists.** Analytics live feed, the Library list and the assistant Inbox. The ✦ mark turns into the spinner (M276 states). The reader and Home never get it, so a scroll up is never taken for a reload.
- **M345. Reading fonts in Aa.** Body face: Sans, Serif, Mono, and a dyslexia-friendly face (Atkinson Hyperlegible); letter and word spacing as two steps each. It sits beside the size and width controls and joins the presets (reading presets exist on master).
- **M346. One selection menu.** Today Highlight, Ask ✦ (M199), Quote card (M267) and Copy link (M166) would each add their own bar. One menu: Highlight · Note · Ask ✦ · Quote · Link, same order in the reader and the editor, on phone placed under the native callout so the two never overlap. Overflow goes in "⋯".
- **M347. Cite this post.** In the end bar: Copy link, Copy as BibTeX, APA, Markdown link; the ones used for papers on master's References are mirrored. One button with a small menu, remembered last choice.
- **M348. Copy the post as Markdown.** End bar and the "⋯" menu; `/writing/<slug>.md` serves the same text (needs a small route). Code blocks already have their own copy.
- **M349. No one-word last lines.** `text-wrap: pretty` on summaries and card text, `balance` on every card and post title, not only the Library page title (the one place master has it).
- **M350. Cards fit their container, not the screen.** Post, series and stat cards use container queries (`@container`) so the same card works in Home's grid, a rail and a sheet without a media query each. Master only does this in the Library table.
- **M351. The right keyboard on every field.** `inputmode`, `enterkeyhint`, `autocomplete`, `autocapitalize="off"` and `spellcheck="false"` set per field type (slug, URL, email, number, search, code). Master has them on a few fields only.
- **M352. Graph as a list.** A Graph | List switch: posts grouped by topic, sorted by links, same filters, keyboard and screen-reader friendly, and the quick way to explore on a phone where the canvas is cramped.
- **M353. One date and time picker, finished.** Master already has `DateTimeField` (a month grid with arrow keys and a typed time, replacing the native input), so this is not a new component: it adds what it lacks and puts it everywhere. No native `datetime-local`. A field you can type into ("tomorrow 9:00"), a month sheet, presets (Today, Tomorrow, Next Tuesday), the time zone written next to it, and the same control for publish scheduling, Library filters and Analytics ranges (M209, M192).
- **M354. Site health board.** One admin list of what needs care: posts untouched for 12 months, broken links, missing alt text, no cover, no backlinks, series gaps. Each row has its fix button; ✦ proposes the batch as a deck (M279). The per-post checks (linter) already exist; this is the site-wide view.
- **M355. The session never eats a draft.** Five minutes before the token ends, a quiet strip "Signed in for 5 more minutes · Stay signed in". If it ends anyway, a sign-in sheet opens over the editor, the draft stays in place, and saving resumes after sign-in.
- **M356. Same post open somewhere else.** A banner in the editor: "Edited on another device 2 min ago." Compare (opens History, M308), Take theirs, Keep mine. Today the second save silently wins.
- **M357. Cover focal point.** Tap the cover to set the point that matters; the 16:9 card, 1:1 tile, tall phone card and the share image (1.91:1) all crop around it. The preview shows each crop.
- **M358. Optimistic actions with a soft undo.** Like, save, approve, reorder and archive change instantly. If the server refuses, the item returns with "Couldn't save. Try again" and keeps its place; no spinner on the item while it waits.

**Review notes (owner R46, "ensure all new items are good").** Build each item with its note; they came from checking the item against master and the web platform.

- **M340 browser colour.** The site's own light/dark switch, not the OS, decides the page, so the `theme-color` meta is rewritten when the mode changes (a static `media` pair would be wrong). On a topic page the accent only applies if its contrast with the bar text holds; otherwise the page colour stays.
- **M341 back closes the layer.** Only modal layers on touch push a history entry (sheet, lightbox, ⌘K, Contents). Never popovers, menus or hover previews, and never on desktop, where Esc is the key. Closing with ✕ pops the entry so Forward does not reopen it.
- **M344 pull to refresh.** Every gesture needs a button too, so each live list gets a visible "Refresh" control (keyboard and desktop users have no pull). The gesture only works on an inner scroller with `overscroll-behavior-y: contain` (repo rule), so it never fights Safari's own reload.
- **M345 reading fonts.** Atkinson Hyperlegible loads only when chosen (the font stylesheet is already lazy), so no cost for other readers.
- **M347, M348 cite and Markdown.** The `.md` URL sends `X-Robots-Tag: noindex` and a canonical link to the post, so search engines do not see two copies. Needs a small backend route.
- **M350 container cards.** `container-type: inline-size` removes the element's own inline sizing, so it goes on the wrapper (the grid cell), never on the card itself, and the wrapper gets an explicit width. Otherwise cards collapse to zero width.
- **M353 date picker.** Typed phrases use a short fixed grammar (today, tomorrow, next Tue, 22 Dec, 9:00, 9pm), the parsed result shows live next to the field ("Tue 22 Dec · 09:00 IST"), and an unparsed phrase is never guessed: the field says "Try 'tomorrow 9:00'".
- **M354 health board.** Severities (error, warning, info) and a threshold you can change (12 months is only the default). "No backlinks" is info, hidden until you ask, because a good post can stand alone. Anything can be ignored per post and stays ignored (M389).
- **M355 session.** Needs a backend change: the API uses stateless JWTs with no refresh. "Stay signed in" calls one small renew endpoint that issues a new token; there is no session store to add.
- **M356 same post elsewhere.** The real fix is on the server: save sends the `updated_at` it was based on and a stale save gets a 409. The banner is only how the editor shows that 409 (and a light check every minute), so it never depends on timing.


## Small parts (owner R50, 2026-12-21; board 42)
Owner's list: "All drafts schedules live", "Topic items in lists", "remove the bar in content panel in settings ... replace that space with something else", "Stats", "Open ->", "remove more if nothing present", "all compilers rust systems etc in search component", "bar in left panel in topics subcomponents ... replace space with something else", "Seen etc". Read as one change per shared component; wrong readings are listed on the board (section 10).
- **M446** (built 2026-12-21) `.rail-row` loses its 3 px bar on every page (Writing, Discover, Library, Settings, Topic). Progress moves to pips (A), a ring (B) or nothing (C); Library shows the live, draft and scheduled split; Settings shows current values or a state line. The description no longer reserves two lines and empty footer rows are not rendered.
- **M447** Library status filter shows a count per status (segmented, tabs on the table edge, or the stat tiles as the filter); the row it sits in is being aligned by another thread.
- **M448** (built 2026-12-21) Topic, Series and Wiki stat row becomes one strip with a line of context per number; page-header tiles share one shape.
- **M449** (built 2026-12-21) One topic marker for lists, cards and results: tinted pill (A), edge stripe (B) or monogram (C).
- **M450** (built 2026-12-21) Card-header links become a ghost "Open" button (A), arrow disc (B) or a whole title bar (C); "Open", "all" and "+N more" show only when there is more behind them, nothing at 0.
- **M451** (built 2026-12-21) Search palette and phone sheet get a topic row; C shows only topics with hits under a typed query.
- **M452** (built 2026-12-21) New, started, read and updated become one 14 px glyph; "✓ read" and "updated" pills and the half-filled square are deleted.
- **M453** (built 2026-12-21) Motion and touch sizes for the above.
- **M454** (built 2026-12-21) One topic chip bar with counts (Topic page, Home, Articles): 34 px tinted chip, count badge, solid selected state; compact dot-and-count on a phone.
- **M455** One small action button (Open, Why, Snooze, Dismiss, Test, Replace): 34 px, icon, filled primary and borderless rest. Where the insight card places them is board 41's pick.
- **M456** (built 2026-12-21) One status label (Live, Draft, Scheduled, In progress, Stale): tinted pill with a dot, same recipe as the topic pill.
- **M457** (built 2026-12-21) One progress bar: 8 px track with end knob and a value that names its unit; series parts as segments. The 3 px lines are deleted.
- **M464** (built 2026-12-21) Series outcome cards ("What you'll be able to do"): tinted stage with the diagram drawn 1.5 times larger, a 20 px bold title and a 34 px "Part N" button that opens the part.
- **M470** (built 2026-12-21) Editor Explorer (board 42 section 16): Pinned and Recent as two-line cards (title, status pill, edited-ago) with the star in its own column; section labels with count badges; topic-colour dots, an accent bar on the open file, an "Unsaved" pill; one quiet drag hint; the filter shows a file count.

## The assistant in the public navbar (owner, 2026-12-21; board 43)
- **M458** Owner only, and only when the assistant is on: the ✦ button shows in the public header for the signed-in owner when Settings → AI has the assistant on; nothing for anyone else.
- **M459** One button, one meaning: the admin header's ✦ (violet, waiting-count badge, pressed while open, ⌘⇧A); no jobs tray on public pages.
- **M460** Docked beside the page on a desktop, bottom sheet on a phone, same panel and same remembered open state as admin; moving page puts a phone sheet away.
- **M461** Opened from a post it starts with "Looking at: this post"; one conversation shared with the Assistant page.
- **M462** Not shown on the sign-in page or the Assistant page; on a phone reading page ✦ sits in the reader bar before Share.
- **M463** Phone: A ✦ in the header (recommended) or B ✦ in the bottom dock.

### Board 44: Topics index (owner: finish the remaining UI leftovers; covers L-18, L-8, M35, M43, M44)
- **M464** `/topics` is a page listing every topic with a published post; the Articles bar's Topics tab opens it. Old `/tags/…` links still land on their topic.
- **M465** A card shows colour, name, description, posts, series and reading time, three top tags, "n of m read", the newest post and a read bar; the whole card opens the topic.
- **M466** Sort: Most posts (default), Newest, A–Z, in the address (`?sort=`). No filter box.
- **M467** Phone: the chip row of all topics with counts is first under the header on a topic page, current topic filled in its colour.
- **M468** Dates on topic pages never wrap; series parts read "Part 1 · Title" (M35).
- **M469** One topic still shows its card; none goes to Articles.

## P2: one system for "phone"

- **M18. Three named sizes.**
  - Phone at most 760, tablet at most 1100, wide.
  - SCSS mixins plus one JS constant.
  - The 15 old values are deleted.

## Desktop suggestions on the canvas overview → plan items

| Suggestion | Item |
|---|---|
| D1 | M27 |
| D2 | M61 |
| D3 | M62 |
| D4 | M63 |
| D5 | M24 |
| D6 | M45 |
| D7 | M20 |
| D8 | M66 |
| D9 | M53 |
| D10 | M48 |
| D11 | M58 |
| D12 | M30 and M56 |

## Order

1. **Mockups.** Boards 9 to 17+ on the canvas, then your keep or change on all of them.
2. **M0** (measure).
3. **P0** in two PRs: layout and touch with reader and lists bugs (M1–M7, M26–M36, M18a), then assistant and editor (M53, M55–M59). Board-free, so these can start before mockup approval.
4. **Boards into `docs/redesign`** for every approved mockup, then build in this order:
   1. Reader (M22, M23, M61–M65).
   2. Home and lists (M19–M21, M37–M45, M66, M67).
   3. Discover and footer.
   4. Editor (M11, M47–M51).
   5. Admin (M13, M14, M25, M52).
   6. Assistant (M15–M17, M54, M60).
5. Motion (M68–M80) after the screens they animate.
6. Extras (M81–M89) and AI-backed UI (M90–M97). Each AI item gets an AGENT-PLAN section before it is built.
7. M18 with M12, then the M14 burn-down.

## How to answer

Reply per board ("1 A, 3 keep, 5 change: ...") or per item ("M86 no").

Keep sending phone screenshots with "keep" or "change". I log each one here as R11, R12 and so on.
