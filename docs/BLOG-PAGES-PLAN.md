# Blog pages from the v5 mockups — plan

**Status:** planned, not started (2026-09-27).
**Source:** [`mockups/blog-mockups-v5/Blog Mockups.dc.html`](mockups/blog-mockups-v5/)
— open it in a browser; each page has an id (`#2a`, `#1d`, …).

**Visual target: [`mockups/blog-mockups-v6/`](mockups/blog-mockups-v6/)**
([canvas](https://claude.ai/artifact/Y1U6DwKwrRYsouAvsM365M)): the same six pages redrawn in the
genuinebasil.dev family look (§0), plus every other public page and the admin,
each in dark and light. v5 is the source for layout and content, and v6 is the
source for styling. The home page in v6 leads with the latest post and links
straight into it, replacing the current intro text.

Six of the v5 mockup's pages were picked. Everything else in that file (2c tags,
2f 404/offline, 2h–2i, 1a–1c, 1e–1h) is **not** adopted and should not be built
from this plan.

| Id | Page | Route | Size |
|---|---|---|---|
| 2a | Series index | `/series` (redesign) | M, after series record |
| 2b | Series detail + reader progress | `/series/[slug]` (redesign) | M |
| 2d | Archive by year | `/blog/archive` (new) | S, frontend only |
| 2e | Newsletter states | `/newsletter/confirm/[token]`, `/newsletter/unsubscribe/[token]` (new) | M |
| 2g | End of post: like + comments | post page footer | L — comments move to **GitHub Discussions** |
| 1d | Topic page | `/topics/[topic]` (new) | M |

## What exists today

| Area | Today | Gap the mockups expose |
|---|---|---|
| Series | Derived on the frontend from `documents.metadata.series = {name, part}` (`lib/series.ts`); admin reorder via `/admin/series/reorder` | No series *record*: no description, no complete/in-progress status, no stable slug, identity is a name string in JSON |
| Reading state | `lib/siteExtras.ts` keeps recent docs in `localStorage`; `ReadingProgress.tsx` tracks scroll | No "read" mark per post, so no series progress |
| Archive | `WritingIndex` table view already has year divider rows | No dedicated ledger, no per-month density |
| Newsletter | `api/newsletter.rs` confirm/unsubscribe are **GET handlers that mutate** and return inline HTML (`message_page`) | No styled pages; tokens never expire; no resend; unsubscribe only flags `status`; email-link prefetchers (Outlook Safe Links etc.) can confirm or unsubscribe by fetching the link |
| Reactions | `reactions` table, multi-kind emoji, per-reactor dedupe | Mockup wants a single **Like** |
| Comments | Self-hosted `comments` table, `PostComments.tsx`, `/admin/comments` moderation | Replaced by GitHub Discussions (below) |
| Topics | A topic is `metadata.topic`, falling back to the first tag; only colour is stored (`site_settings.topic_colors`) | No description, no topic page |

## Suggested order

0. **Match the genuinebasil.dev family look** (next section). This comes before the
   pages so they are styled once, in the family's tokens, instead of being built
   in today's styling and then re-skinned.
1. **2d Archive**: frontend only, no schema change, quick win.
2. **2e Newsletter**: fixes real correctness problems (mutating GETs, no expiry).
3. **Series record**, then **2a + 2b** on top of it.
4. **1d Topic page**: uses series counts from step 3.
5. **2g End of post**: Like first (small), then GitHub comments (largest; needs
   the open decision below settled first).

---

## 0 — Match the genuinebasil.dev family

The blog should read as part of the same site as the apex
([`genuinebnt/landing`](https://genuinebasil.dev/), local `~/projects/landing`) and
**anneal** (`~/projects/learn-rust/web`, which already follows it). Today it still
uses the NotiQ-era look: Inter + Lilex, `#0d0f12`, a crowded navbar. The v5 mockup
also inherits that look, so **take the v5 layouts, but style them in the family's
tokens.**

What the family shares (read from the apex HTML, `Blog.dc.html` and anneal's
`src/styles/design.css`):

| Element | Family | Blog today |
|---|---|---|
| Ground | Cool near-black (`#0A0C0F` / `oklch(0.165 0.012 255)`), panels one step up, hairline `line2` borders; light twin via `data-theme` + OS preference | `#0d0f12`, NotiQ surfaces |
| Type | **JetBrains Mono** for nav, labels, eyebrows and stats; a geometric display sans at heavy weight with tight tracking (Space Grotesk on the apex, Plus Jakarta Sans on anneal) | Inter UI + Lilex code |
| Section header | Letter-spaced mono label, then a hairline rule, then a right-aligned mono count (anneal `.sech`) | `PageHeader` eyebrow |
| Backdrop | Faint 56–72px square grid behind the page | none |
| Brand | Four-colour dot mark (amber / violet / teal + neutral); hostname as logo with a dim suffix (`anneal`<dim>`.genuinebasil.dev`</dim>) | `TypewriterBrand` |
| Project key colour | amber = cairn, violet = marginal, **teal `#3FC79A` = blog** | accent `#00d4a4` |
| Components | 8px-radius panels, 28px padding, 4px-radius buttons, pill chips with an `on` state, hover lift on cards | NotiQ cards |
| Header | Lean: mark + hostname, mono nav coloured per area, one stat, theme toggle, avatar | clock, pomodoro, countdown, notifications, accent wheel, search |

Plan:
- **Tokens:** add a `family` palette to `styles/_tokens.scss` from the apex/anneal
  values, with a light twin, and make it the **default** site theme. Keep the
  theme families (nord, gruvbox, …) as reader options; the landing page's blog
  project page lists them as a feature.
- **Copy the tokens; don't share a package.** The apps use three stacks (static,
  Vite, Next), and loading a stylesheet from the apex at runtime would tie their
  deploys together. Follow anneal: a header comment naming the source of truth
  ("copied from `landing/Main.dc.html`; change it there first").
- **Type:** JetBrains Mono replaces Lilex as the default mono. The display face is
  used for headings; long-form article body stays a reading face (open question
  below). Both go through the existing `lib/fonts.ts` settings, so this only
  changes defaults.
- **Header:** brand becomes the dot mark + `blog`<dim>`.genuinebasil.dev`</dim>,
  linking to the apex. Mono nav. Default navbar config (`lib/navbar.ts`) drops to
  search + theme toggle. Clock, pomodoro, countdown and notifications stay
  available in admin navbar settings, just off by default. No widget code is
  deleted.
- **Page scaffolding:** a shared `SectionHeader` (label / rule / count) and the grid
  backdrop, replacing `PageHeader` on public pages.
- **Topic accents** stay per topic, but check each against the new ground for
  contrast (the family's colours are tuned for it).
- **Verify** side by side with the apex and anneal in both themes (prod build;
  see CLAUDE.md headless note).

Open questions (the owner decides):
1. **Display sans:** Space Grotesk (matches the apex) or Plus Jakarta Sans
   (matches anneal)? Leaning Space Grotesk, since the blog is linked from the apex.
2. **Article body face:** keep Inter for long-form reading, or use the display
   sans throughout? Geometric display faces tire the eye over 20-minute reads, so
   the recommendation is to keep a reading face for the body.

## 2d — Archive by year

- New route `/blog/archive`. The aside shows total posts and per-year counts; its
  "Grid view ↗" link goes back to `/blog`.
- Per year: a 12-cell month strip, where each cell's accent opacity scales with
  that month's post count, then month groups of `day · title · topic dot · read time`.
- Pure grouping in `lib/archive.ts` (`groupByYearAndMonth(posts)`) with a Vitest
  suite (empty months, year boundaries, timezone of `published_at`). Data comes from
  the existing `getPosts()`; no backend change.
- Add to `sitemap.xml`.

## 2e — Newsletter states

Three states, all rendered by the **frontend**; the backend becomes JSON-only.

1. **After submit** ("Check your inbox"): inline state of `Subscribe.tsx`, showing
   the address, a *Resend link* button, and "expires in 24h".
2. **`/newsletter/confirm/[token]`** ("You're subscribed"): shows the latest post
   card.
3. **`/newsletter/unsubscribe/[token]`** ("Unsubscribed"): links `/feed.xml` and
   `/feed.json` as alternatives, plus a *Resubscribe* link to the form.

Backend changes:
- `confirm` / `unsubscribe` become **`POST`** JSON endpoints. The frontend page
  posts on user action, not on load, so link scanners can't trigger them.
  `message_page` is deleted.
- Add a `List-Unsubscribe` + `List-Unsubscribe-Post: List-Unsubscribe=One-Click`
  header (RFC 8058) to notify-on-publish mail, so inbox "unsubscribe" buttons work
  without a page visit.
- **Token expiry:** migration adds `token_expires_at` (24h). Expired confirm →
  a "link expired, resend?" state.
- **Resend:** `POST /api/newsletter/resend`, rate-limited like `subscribe`, always
  200 whether or not the address exists, so it can't be used to test whether an
  address is subscribed.
- **Unsubscribe deletes the row.** The mockup copy promises "deleted, not just
  flagged", so the code has to actually delete it. `status = 'unsubscribed'` goes
  away. Resubscribing starts a fresh double opt-in.
- Confirm response includes the latest published post (`slug`, `title`, `topic`,
  `reading_min`) for the card.
- Consolidate the duplicate `unsubscribe` implementations in `infra/repo.rs` and
  `infra/subscribers.rs` while there.
- Email links (`infra/outbox.rs`) point at the frontend routes.

## Series as a first-class record (prerequisite for 2a/2b)

Series identity is currently a name string inside JSON. That's the root cause
behind most of what 2a/2b can't show, so fix it at the schema:

- Migration: `series (id, slug unique, name, description, topic, status
  'ongoing'|'complete', created_at)`; `documents` gets `series_id` (FK, nullable)
  and `series_part int`, with a unique index on `(series_id, series_part)`. Backfill
  from `metadata.series`, then drop that key.
- Domain: `SeriesStatus` enum and a `SeriesSlug` (reuse `Slug`). Keep the invariant
  that part numbers in a series are contiguous from 1 in the domain, and unit-test it.
- `domain/reading.rs` / `domain/graph.rs` read series order from the new columns
  (their existing series tests must keep passing unchanged, since that shows the
  refactor preserved behaviour).
- Public API: `GET /api/series` and `GET /api/series/{slug}` return name,
  description, topic, status, parts (slug, title, summary, part, reading_min,
  published_at), a derived date span, and `next_part_drafting: bool` (true when an
  unpublished post exists in the series). Draft titles are never exposed.
- Admin: `/admin/series` gains create/edit (name, description, topic, status).
  The editor's series picker selects a series record instead of typing a name.
- ARCHITECTURE: ER diagram + ADR for the move off `metadata.series`.

## 2a — Series index

- Header: counts (series · parts · in progress).
- One card per series: topic dot + status pill (complete / in progress), name,
  blurb, **segment bar** (one segment per published part, plus a hollow one when
  `next_part_drafting`), meta line (`N parts · part N+1 drafting`, total minutes,
  date span), "Start at part 1 →".
- Right column: first 4 parts, then "+N more".
- Replaces `SeriesList.tsx` / `SeriesGridCard.tsx`. Check what else uses them
  before deleting.

## 2b — Series detail with reader progress

- Sticky aside: title, description, facts (parts · status, total read, topic,
  written span), and **your progress** (`3 / 8`, segment dots, "Continue with
  part 4"). If the aside scrolls, it needs `overscroll-behavior: contain` (CLAUDE.md
  rule).
- Main column: parts as a vertical **track**: a numbered dot per part (read /
  up next / not started), title, summary, date, state, minutes.
- **Progress is per-device** (no reader accounts): new `lib/readingHistory.ts`
  stores read slugs in `localStorage`. A post counts as read when
  `ReadingProgress` reaches the end of the article. "Up next" is the first unread
  part. The track is server-rendered as all "not started", and progress is
  applied after hydration so there's no hydration mismatch. Vitest for the pure
  "next unread part" logic. Wrap storage access in try/catch (private mode).

## 1d — Topic page

- Route `/topics/[topic]`. The page takes the topic's hue, reusing the existing
  per-topic accent mechanism (`PostTopicAccent`, `data-topic`).
- Header: breadcrumb `articles / topics / <topic>`, name, **description**, stats
  (posts · series · minutes of reading · since <first published month>).
- Filter chips: tags that co-occur on the topic's posts, with counts. Filtering is
  client-side.
- **Start here**: up to 3 admin-picked posts (series parts show their part badge).
- Ledger: `title + summary · series part (e.g. P3) · date · read`, paginated.
- Data model: topics only have a colour today. Grow `TopicColor` into a `Topic`
  settings entry `{key, color, description, start_here: [slug]}`, still stored in
  `site_settings`, edited at `/admin/settings/topics`. Rename the type and the
  settings key in one migration instead of adding a parallel "topic metadata" blob.
  Fallback when `start_here` is empty: the first part of each series in the topic,
  then the oldest posts.
- Topic pills on post pages and cards link here.
- Open: the breadcrumb implies a `/topics` index. Either build a minimal one
  (topics with colour, description and counts) or point the breadcrumb at
  `/blog?topic=`. Lean towards the minimal index.

## 2g — End of post: like + GitHub-backed comments

### Like
- One **Like** button showing the count ("Liked · 42"), labelled "No account needed.
  One per reader.", next to share / copy link.
- Reuse `reactions` with a single kind `like`. The per-reactor unique constraint
  already enforces one per reader. Migration: one `like` per distinct reactor per
  post (from any kind), then drop the other kinds. `Reactions.tsx` becomes
  `LikeButton.tsx`.

### Comments → GitHub Discussions

The self-hosted comments are replaced by a **GitHub Discussion per post**. The
composer in the mockup (name + textarea + "Post comment") becomes **"Comment on
GitHub"**. The thread (avatars, author badge, one level of replies, `reply` /
`link` actions) keeps the mockup's styling.

**Recommendation: render the Discussion natively; readers write on GitHub.**
The backend mirrors the Discussion through the GraphQL API and the page renders
it with our own components. This matches the mockup's styling, is server-rendered,
and adds no third-party iframe or script. The first-party-only posture and CSP
stay as they are, and there's no GitHub OAuth app to run. The cost is that
readers leave the page to comment.
*Alternative:* **giscus** (iframe). It allows in-page posting, but styling is
limited to a custom CSS theme inside an iframe, and every post loads github.com
scripts. **This is the one open decision; settle it before starting 2g.**
The blog's project page on the apex says "every social feature written
first-party rather than embedded". The native option keeps that claim roughly
true; giscus doesn't. Either way, update that copy in `landing/Blog.dc.html`
when comments move.

Mechanics (native option):
- **Config:** `GITHUB_COMMENTS_REPO`, `GITHUB_COMMENTS_CATEGORY`, `GITHUB_TOKEN`
  (fine-grained; Discussions read/write on that one repo only),
  `GITHUB_WEBHOOK_SECRET`, `GITHUB_OWNER_LOGIN` (drives the "author" badge).
- **Thread creation:** on first publish, an **outbox** job (`0015_outbox`, which
  gives retries for free) calls `createDiscussion` (title = post title, body =
  canonical post URL). A migration adds `documents.discussion_number`.
- **Port:** `CommentThreads` in `app/ports.rs` (`thread_for(slug)`,
  `create_thread(post)`). The GitHub adapter lives in `infra/github_discussions.rs`,
  and tests use a fake. It's a real IO boundary, and it replaces the existing
  comments repository port rather than adding a new abstraction.
- **Read path:** `GET /api/posts/{slug}/comments` keeps its route but returns a
  DTO built from the Discussion: comments + replies (one level), `author_login`,
  `avatar_url`, `is_author`, `created_at`, `url`, `body_html`. **Bodies are
  rendered from GitHub's raw markdown `body` through our own comrak pipeline with
  raw HTML disabled.** GitHub's `bodyHTML` is never trusted into our page.
- **Freshness:** cache per post in `infra/cache.rs`. `POST /api/webhooks/github`
  (verifies `X-Hub-Signature-256` with a constant-time compare) invalidates the
  post's cache on `discussion_comment` / `discussion` events. The TTL is the
  fallback if a webhook is missed.
- **Moderation moves to GitHub** (hide / lock / delete there). `/admin/comments`,
  `PostComments.tsx`'s composer, the honeypot and the comment rate limiter are
  removed.
- **Existing comments:** a one-time migration posts each existing comment into its
  post's Discussion from the owner account, quoting the original name and date.
  After that, the `comments` table is dropped. Check the production row count
  first; if it's trivial, archiving is enough.
- **Docs:** new ADR superseding the Phase 6 "giscus: not needed" line; ROADMAP
  Phase 6 row updated; ARCHITECTURE system diagram gains GitHub as an external
  system; ER diagram drops `comments` and adds `discussion_number`.

---

## Cross-cutting

- Nav: the mockup's `BlogNav` has a "Series" link. Check it against the admin
  navbar config (`lib/navbar.ts`) instead of hard-coding it.
- Sitemap: add `/blog/archive`, `/series/*`, `/topics/*`.
- Headless verification needs a production build; `next dev` doesn't hydrate
  under headless Chrome.
- Each page gets a CHANGELOG entry when it ships; each schema change updates
  ARCHITECTURE's ER diagram in the same change.
