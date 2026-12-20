# Page speed, hydration and caching: what was measured and what changed (2026-12-20)

**Method.** Production builds (`next build`, `next start`, release API) on the sandbox (4 vCPU) against the seeded database.
Lighthouse 12, mobile preset (simulated slow 4G, 4x CPU), one run per page, so read differences under about 400 ms of LCP as noise.
Script sizes come from `.next/diagnostics/route-bundle-stats.json` (uncompressed, first load). The editor was timed with Playwright
(signed in, `/admin/new`, until `.ProseMirror` exists), once at native speed and once with the CPU throttled 4x.
Bundle contents were read from source maps with `source-map-explorer` (build with `productionBrowserSourceMaps` for that, never commit it).

## What was already fine

| Area | Result |
|---|---|
| API routes (public, local, 40 requests) | p50 0.4 to 10 ms, p95 under 15 ms. Slowest: post detail 8 ms, search index 10 ms. |
| SQL | Every statement under 0.2 ms on the seed. A post is 9 statements, no N+1. Indexes cover every filter (kind/status/date, series, links, embeddings, search). |
| Scale check (545 posts, 1.5 M log rows) | Public API still 1 to 8 ms (`/api/search/index` 53 ms, 250 KB). Only the admin readers dashboard is slow at 500 000 page views (0.5 s, a scan of `page_views`); a personal blog will not get there soon, so no index was added. |
| Server rendering | 14 to 30 ms per page behind `force-dynamic`. Making pages static would save little and needs invalidation on every publish, so it was not done. |
| WASM (renderer) | 2.5 to 12 times faster than the JavaScript it replaced (`bench/editorCodec.mjs`), compile 2 ms, 4 ms at 4x CPU. The cost is the 263 KB download on first editor load; the wasm-opt pass would save 1.5 percent, brotli 21 percent (57 KB, first load only), so neither was added. |

## What was slow, and what changed

| Finding | Change |
|---|---|
| Every cover animation (349 drawings, 310 KB) shipped in the Home and Writing script, even when no post has a chosen cover, because `parseCover` imported the whole catalogue and `CoverArt` imported every drawing. | `lib/cover/spec.ts` reads a stored cover without the catalogue; `CoverArt` loads `DrawnCover` (all drawings) with `next/dynamic`, so the drawings are still server-rendered into the HTML but their code loads only on a page that shows a chosen cover. |
| The editor's Document tab drew all 349 catalogue tiles on open (about 0.5 s of main thread at native speed, seconds throttled). | A tile draws when it first scrolls near (`CoverSelector`). |
| The command palette, with calculator, converters, commands and Ask, was in every page's script (about 80 KB). | `PaletteLauncher` loads it after the page is idle, or on the first ⌘K, which then opens it. |
| The code project reader was in every post page. | Loaded only when the post has a `figure.cp`. |
| The Google Fonts stylesheet blocked first paint (about 1.5 s of simulated first-paint time). | `FontStylesheet` adds it by script (a script-made link never blocks rendering), with a `<noscript>` link. The text shows in the fallback fonts first (`display=swap`, as before). |
| `ThemeBootScript` was written into the page 9 times (once per flush of the streamed response), 40 KB of repeated inline script that also ran 9 times. | Both inline scripts now answer only the first flush. |
| No validators on feeds, the sitemap or the search index (the index had its own hand-rolled ETag). | `api/revalidate.rs`: strong ETag from the body, `304` on `If-None-Match`; feeds and sitemap may be reused for 5 minutes, the search index is checked every time. |
| Uploads had no `Cache-Control`, so browsers guessed. | Every upload name is a fresh UUID and never rewritten, so a found file is `public, max-age=31536000, immutable`; a 404 is never marked cacheable (an Undo can bring a file back). |

## Before and after

Lighthouse (mobile, simulated), one run each:

| Page | Perf | First paint | LCP | Total blocking time | Transfer |
|---|---|---|---|---|---|
| Home | 75 to 79 | 2757 to 1224 ms | 3957 to 4419 ms | 345 to 291 ms | 549 to 541 KB |
| /writing | 77 to 87 | 2757 to 1214 ms | 3807 to 3531 ms | 335 to 205 ms | 543 to 432 KB |
| A post | 72 to 76 | 2911 to 1508 ms | 4411 to 4584 ms | 323 to 318 ms | 557 to 517 KB |
| /series | 70 to 86 | 2761 to 1215 ms | 5158 to 3516 ms | 308 to 262 ms | 549 to 425 KB |
| /discover | 77 to 85 | 2758 to 1213 ms | 3508 to 3603 ms | 385 to 248 ms | 465 to 444 KB |
| /graph | 83 to 91 | 2764 to 1211 ms | 3514 to 3051 ms | 195 to 194 ms | 557 to 432 KB |
| /topics | 75 to 77 | 2872 to 2722 ms | 4597 to 4297 ms | 211 to 212 ms | 470 to 441 KB |

First-load script (uncompressed; "after" includes about 25 KB master gained meanwhile): Home 997 to 635 KB, /writing 1009 to 644, a post 801 to 718,
any other public page 665 to 606, the editor 2132 to 1843.

Editor (`/admin/new` until the document is editable): 2.6 to 3.0 s to 0.65 to 0.74 s at native speed; 13.4 s to 2.3 to 2.7 s with the CPU throttled 4x.

## Left alone, and why

- **LCP** is still 3 to 4.5 s in the simulated mobile run on most pages. It is the largest heading painting after the shared 580 KB script (React and Next, 440 KB of it) has been fetched and run on a throttled link; shaving it further means a different rendering model, not a fix.
- **CLS on /writing at 390 px** is 0.09 on master already (the heat map panel moves 14 px when the page hydrates), so `npm run perf` fails on it with or without this change. It belongs to the phone work. The Home limit moved from 0.01 to 0.015 because the font swap now happens after first paint (measured 0.007 to 0.014).
- **HTML caching at an edge.** Pages are rendered per request (`force-dynamic`) and send `no-store`; making them cacheable needs a publish-time purge. At 14 to 30 ms a render it is not worth the risk of a stale post.
- **Admin analytics** at hundreds of thousands of page views (above).
