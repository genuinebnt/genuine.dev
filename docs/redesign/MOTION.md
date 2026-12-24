# Motion and effects (anneal port)

Source of truth: `genuinebnt/anneal` `web/src` (design.css, layout.css, kit.css, components/kit.tsx) and the motion block of `folio.css`. Everything is time-based (CSS durations, or elapsed-ms in JS), so it runs the same at 60, 120 and 144Hz. Reduced motion is honoured by the OS setting and by the reader's own "Reduce motion" switch (`html[data-motion="reduce"]`, `_motion.scss`).

| anneal effect | Here | Where it lives |
|---|---|---|
| `--ease` decelerate curve | `--ease` | `_tokens.scss` |
| Overshoot curve (pops, switch thumbs) | `--spring` (replaces `--ease-spring`) | `_tokens.scss` |
| Old `--dur-*`, `--ease-out`, `.reveal`, `.route-fade` | removed; literals + `--ease`, `.k-rv`, `.k-route` | all partials |
| Accent: `accent-color`, caret, `::selection`, `::placeholder`, focus ring, field focus border | one zero-specificity layer on `--acc` (so topic/page overrides recolour it) | `_motion.scss`, `_base.scss` |
| Hardcoded reds/pinks/blues/greens in admin, components, editor, status pills | `--bad`, `--pink`, `--fnc`, `--vio`, `--grn`, `--warn` via `color-mix`; `--on-acc` for ink on fills | `_admin`, `_components`, `_editor-inline`, `_misc-pages` |
| Route change (M126) | React `ViewTransition` keyed by path; header stays still | `components/motion/PageTransition.tsx`, `_transitions.scss` |
| Loading skeleton on a route change | only after 300 ms (`LOADING_LINE_DELAY_MS`); a quicker page goes straight from old to new | `components/motion/useSlowPage.ts` and `PageSkeleton` for public pages, `OnceSlow.tsx` around the `loading.tsx` of admin pages |
| Nothing works while a page comes in | `oncePageSettled(run)`: measuring, observers and libraries wait for the end of the change; markup is changed in a layout effect, attributes on `html` in an insertion effect | `lib/pageSettled.ts` |
| Title glides into the page (M68) | `.vt-headline` on destinations, `data-vt-title` on titles | `components/motion/NavigationMotion.tsx`, `PendingHeadline.tsx`, `lib/navMotion.ts` |
| Light and dark circle (M80), loading line (M163), header edge (M167), accordions (M139) | | `lib/motion.ts` (`revealChange`), `_transitions.scss`; `__setTheme` (`lib/theme.ts`) holds every colour fade off while light and dark swap. The circle is played by script, so nothing about it is set on `html` for every element to inherit |
| A block below the fold rises in when scrolled to | `section`, `.ly-pn` (never the article, dialogs or the editor) | `components/motion/ScrollReveal.tsx`, `lib/reveal.ts` |
| Tile numbers roll up (M114), heatmap fills by week (M116) | `ui/RollIn`, `.wri-heat-wk i` | `_transitions.scss` |
| Rings and bars grow from empty | `%bar-grows` with `--grow` | `_motion.scss` |
| Diagrams draw when first read | `.diagram-wrap` in a post | `lib/drawDiagrams.ts` |
| Rows move, enter and leave on filter and sort (M73) | `motion/Reflow` | `_transitions.scss` |
| Whatever a press brings in rises 6 px into place, and what it takes away folds up (a layer fades), wherever it is | nothing to add: `watchPresses` watches the page. `data-own-motion` on a part that moves by itself keeps it out. Still on purpose: what someone types, arrow keys, a page as it loads, parts under 5,000 px², more than 12 rows going at once, a part taller than 640 px going, texts being written | `lib/pressMotion.ts`, installed by `SiteEnhancements` |
| A part shown by a class or a data attribute on something above it | `@include appears` on that part: `watchPresses` only sees what is put in, taken out or has `hidden` changed | `_tokens.scss` |
| A control pointed at, chosen or switched on turns its colours over `--dur-fast` | one zero-specificity rule for links, buttons and rows with a role; a control with a transition of its own has to list `color` itself | `_transitions.scss` |
| Menus, dialogs and toasts leave (M137) | by themselves after a press; `ref={leaveMotion}` / `useLeaveRef(ref)` for what can also leave without one (a toast's time is up) | `lib/leaveMotion.ts`, `_transitions.scss` |
| Undo toast time bar, held while read (M119) | `.k-toast .ttl`, `holdToast`/`releaseToast` | `lib/toast.ts`, `_kit.scss` |
| Sliding pill on segmented controls (M135) | `.k-seg` (not `.tones`), pure CSS over equal columns | `_kit.scss` |
| A picture grows from its place into the viewer (M164) | `openImageLightbox` | `lib/imageLightbox.ts` |
| Panel/tile rise stagger (`ly-rise`), `s-rise`, `cat-rise` | `.ly-page` stagger, `.k-rv`, `.k-stag` | `_reading-kit.scss`, `_motion.scss` |
| CTA shine, `.shine` | `.k-shine`, `.k-btn.go` | `_motion.scss`, `_kit.scss` |
| Bump on change | `.k-bump` | `_motion.scss` |
| Alert halo | `.k-halo` | `_motion.scss` |
| Live ping, marquee, lift, grow | `.k-ping`, `.k-marq`, `.k-lift`, `.k-grow` | `_reading-kit.scss` |
| Press ripple (`installPressEffects`) | `lib/pressEffects.ts`, installed by `SiteEnhancements`; hosts: `.k-btn`, `.k-cta`, `.k-shine`, `[data-ripple]` | `lib/`, `_motion.scss` |
| Count-up (`CountUp`, 900ms ease-out cubic) | `components/ui/CountUp.tsx`, `countUpValue` in `lib/motion.ts`; first user: Analytics server tiles | `lib/motion.ts` |
| Tooltip `hinted` | `data-tip` on any element, drawn by `components/ui/TooltipLayer.tsx` (`.k-tip`); never the native `title` | `_kit.scss` |
| RGB accent words | `.rgb` | `_motion.scss` |
| Page strip: the colours flow (9 s a round, up to 8 times faster with the scroll speed), the tip's glow swells, light runs along it once at the page's end | `PageStrip`, `useScrollProgressLine` (`--rush`, `data-filled`, `data-full`), `stripRush` | `components/header/`, `lib/scrollProgress.ts`, `_header.scss` |
| Toast entrance, popover/palette `nt-in`/`hd-pop-in`, view transitions | already ported | `_kit`, `_notifications`, `_header`, `_post` |
| Skeleton shimmer | `k-shim` | `_kit.scss` |
| Footer timeline: bars grow once when first scrolled to, oldest first (they stand still where a theme has put something on them); the "today" cursor blinks | `k-grow-up`, `k-fade-out` | `components/footer/Timeline.tsx`, `_footer.scss` |
| Header clock, focus timer (`MiniTimer`, `FocusTimer` card) | `HeaderClock`, `HeaderTimer`, `lib/focusTimer.ts` | `components/header/`, `_header.scss` |
| Accent tints (`--acc-bg`, `--sel`, presets) | one rule on `:root, [data-topic]`; anneal's nine presets | `_tokens.scss` |
| Motion tokens (board 25, M174) | `--dur-fast` 120ms, `--dur` 180ms, `--dur-slow` 280ms, `--stagger` 45ms, each times `--motion-scale`; `lib/motionTokens.ts` for script (a test keeps them equal) | `_tokens.scss`, `lib/` |
| One moment at a time, stagger stops at 8 (M171) | `claimMoment`/`releaseMoment`, `staggerDelayMs`, `.k-stag` | `lib/oneMoment.ts`, `lib/motionTokens.ts` |
| Motion test at 60 and 120 Hz (M173), raw-duration ratchet (M174) | `npm run motion` plays the compiled stylesheet and `CountUp` on a virtual frame clock; `scripts/check-motion-durations.py` fails an added raw `ms`/`s` in SCSS (opt out with `motion: <why>`) | `frontend/motion/`, `scripts/` |
| Every endless loop rests off screen (M172), and lit words (`.rgb`) move in 16 steps a second | `runLoops` sets `data-loop-paused` | `lib/loops.ts`, `_motion.scss` |
| A loop moves only `transform` and `opacity`, so the graphics card runs it: live dots, waiting places, coloured lines | `dot-ping`, `dot-breath`, `dot-beat`, `waiting`, `colour-line` | `_tokens.scss` |
| Assistant mark, five states (M276) | `AgentMark` / `.k-mark` | `components/ui/AgentMark.tsx`, `_kit.scss` |

Not ported: anneal's Graph page physics (another thread), Celebration confetti/seal (no matching board).

Checks: `npm run motion:hidden` presses every control on every page, desktop and phone, and lists what comes or goes in one step (`parity/review/motionGaps.mjs`; about 20 minutes, `--only home,library` for some pages). `lib/motionEffects.test.ts` (easing is time-based, ripple geometry, no retired motion tokens, no colour literals outside theme definitions).
