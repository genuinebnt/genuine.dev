# genuine.dev — Roadmap

A Rust + React full-stack **portfolio + technical blog**, built as a **DB-backed CMS**.
Dark, terminal-inspired aesthetic (NotiQ design system). MVP-first, deliberately
extensible — the post-MVP plan is where the fun over-engineering lives.

**Primary goal:** publish from the browser admin; Postgres is the single source of
truth. No git/file ingest step.

**Last updated:** 2026-07-12 · **Stack:** ADR-013 — Rust axum JSON API (`backend/`) +
Next.js 16 + React 19 + TypeScript (`frontend/`). ⛔ Supersedes the Leptos/maud MVP
(ADR-009); see [REACT-MIGRATION.md](REACT-MIGRATION.md).

> **Next wave (planned, not built):** [IMPROVEMENT-PLAN.md](IMPROVEMENT-PLAN.md) — reading, discovery, author tools,
> reliability, reach, UI/UX and the Harper false-positive fix, with a recommended sequence and a prioritised top 10 and, in §13, the work packages (migration and ADR ranges reserved per package).

---

## 1. Decisions (locked)

| Area | Decision | Why |
|---|---|---|
| Backend | Rust modular monolith on **axum** — hexagonal (domain / app / infra / api) | One language for render pipeline, auth, email, search; not microservices. |
| Frontend | **Next.js App Router** + React 19 + TypeScript + SCSS (NotiQ tokens) | Stable ecosystem; TipTap WYSIWYG; SSR for SEO; clean API boundary. |
| Rendering | **Rust** — comrak GFM + syntect on save; frontend displays `body_html` | Keeps syntax highlighting server-side; one render path for feeds + site. |
| Authoring | **Browser admin only** → Postgres | Classic CMS; revision history replaces git's version trail later. |
| Auth | **JWT** (Bearer) for admin; argon2 password hash | Stateless API; no tower-sessions in the split stack. |
| Database | **Postgres** via sqlx (runtime-checked queries, ADR-011) | FTS, relational features, pgvector later. |
| Hosting | Single VPS + **Caddy** + Docker Compose | Full control, cheap, good ops practice. |
| Newsletter | In MVP scope — double opt-in + send on publish | Subscribers from launch; real provider still TODO. |

---

## 2. Where we are (2026-06-28)

### ✅ Shipped — foundation & migration

| Layer | Done |
|---|---|
| **Backend API** | `GET /api/posts`, `/projects`, `/pages/:slug`, search, feeds, newsletter, comments API, admin CRUD, JWT login, image upload |
| **Render pipeline** | comrak + syntect, reading time, directive registry (`:::timeline`, `:::eyebrow`, `:::featured-*`, `:::uses-section`, `:::now-*`, `:::portfolio-projects`, …) |
| **Dev UX** | `just dev` (Postgres + migrate + seed + backend + frontend), auto `seed_missing` on debug startup |
| **Deploy artifacts** | `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.prod.yml`, `Caddyfile`, CI workflows |

### ✅ Shipped — public site

| Route | Notes |
|---|---|
| `/` | CMS `pages/home` — hero + `:::featured-articles` / `:::featured-projects` slots |
| `/blog`, `/blog/:slug` | Two-column writing index; post shell with TOC, reading progress, prev/next |
| `/projects` | Grid + CMS project pages + **static case studies** (NotiQ, genuine.dev, db-labs) |
| `/about`, `/uses`, `/now` | Panel layout — TOC scroll-spy, reading progress (uses/now), Edit FAB |
| `/tags`, `/tags/:slug` | Tag cloud + per-tag landing pages |
| **Post comments** | Self-hosted, unauthenticated, flat (`PostComments.tsx` + `useComments` hook) |
| **Scheduled publishing** | Background worker (`infra/scheduler.rs`) publishes drafts whose `metadata.scheduled_for` is due, 30s tick |
| **Global** | Nav + ⌘K palette, 7 DB-backed theme families + custom themes + accent picker, per-topic fixed-hex accents, light/dark, RSS/sitemap |

### ✅ Shipped — admin

- JWT login, dashboard (posts / projects / pages filters, stat cards)
- **3-panel editor**: file tree (posts · projects · pages/) · TipTap + tabs · Meta / Outline / Diagnostics
- **Autosave** to localStorage (restore-on-reopen) — no concurrent-edit conflict
  detection yet (two tabs editing the same doc can silently clobber each other)
- Draft ↔ publish, delete, theme settings page (`/admin/settings/theme`)
- **Editable:** all CMS docs except static case-study slugs (hidden from project tree)

### 🔶 Partial / stubbed

| Feature | State |
|---|---|
| Newsletter | Subscribe + confirm API + real SMTP `Mailer` (`infra/mailer.rs`, live whenever `SMTP_*` env vars are set) — no dedicated provider HTTP API (Resend/SES) integration, but SMTP works against any provider's SMTP endpoint |
| Media | Local upload dir + DB-tracked media library, wired into the editor; no S3 / AVIF pipeline |
| Deploy | Artifacts written; **no verified VPS run** yet |

---

## 3. Architecture today

```
Browser ──▶ Next.js (SSR/CSR) ──fetch──▶ axum JSON API (:3001)
                                              │
                                    domain ← app ← infra
                                              │
                                         Postgres
```

- **Inbound adapter:** `backend/src/api/` — thin handlers, `ApiError` → HTTP.
- **Outbound adapters:** `infra/repo.rs`, `render.rs`, `auth.rs`, `mailer/`, uploads.
- **Frontend:** `frontend/app/` routes, `components/`, `lib/api.ts` (SSR uses `API_INTERNAL_URL`).
- **Prod:** Caddy → Next for pages, proxies `/api`, `/feed.xml`, `/uploads` → backend.

Detail: [ARCHITECTURE.md](ARCHITECTURE.md) · migration notes: [REACT-MIGRATION.md](REACT-MIGRATION.md).

---

## 4. Content pipeline

```
Admin editor (TipTap → markdown body + form fields)
        │  Save / Publish
        ▼
  MarkdownRenderer (comrak + syntect + directives)
        ▼
  documents table (body_markdown + body_html + metadata JSONB)
        │
  reads ▼
  Next.js pages (dangerouslySetInnerHTML on body_html + React shells for slots)
```

**Document kinds:** `post` · `project` · `page`

**Pages (kind = page):** `about`, `home`, `uses`, `now` — editable in admin under `pages/`.

**Static case studies:** React pages at `/projects/notiq`, `/projects/genuine-dev`,
`/projects/db-labs` — intentionally not CMS (bespoke layout + demo blocks).

**Seed:** `just seed` inserts missing docs; `just seed-refresh` re-renders all seed
content after directive changes.

---

## 5. Database model (Postgres)

Core tables (see migrations):

- **`documents`** — posts, projects, pages (`kind`, `slug`, `body_markdown`, `body_html`, `metadata`, `search_tsv`, …)
- **`tags`** + **`document_tags`** — tagging + per-tag accent colors
- **`users`** — single-owner admin
- **`subscribers`** — newsletter (email, status, tokens)
- **`comments`** — threaded-by-post comments (API ready)
- **`document_revisions`** — snapshot-on-save version history (deduped, newest-50)
- **`notifications`** — admin alerts (scheduled publishes, future alert types)
- **`reactions`** — anonymous per-post emoji reactions, deduped per reactor
- **`media`** — uploaded-file metadata (original name/type/size) for the media library
- **`site_settings`** — key/JSONB owner config: `site_theme`, `custom_themes`, `topic_colors`
- **`request_logs`** + **`page_views`** — first-party analytics (server request metrics
  and frontend page-view beacons, tracked separately since the backend only sees API traffic)

Future tables (post-MVP): `link_previews`.

---

## 6. Design system & pages

**Source of truth:** `docs/notiq_portfolio.html` + `docs/mockups/ui-ux-mockup.html` →
`frontend/styles/globals.scss` (CSS variables, panel rails, feat-cards, post-shell, …).

**Theming:** `[data-theme]` presets, `[data-topic]` accent overrides, boot script in
layout (no flash). Admin theme page previews all presets.

**Information architecture:**

| Route | Purpose |
|---|---|
| `/` | Hero + featured articles + featured projects |
| `/blog` | Article index, tag filter, search |
| `/blog/:slug` | Long-form post — TOC, progress, code, tags, prev/next |
| `/projects` | Project grid |
| `/projects/:slug` | CMS project **or** static case study |
| `/about` | Panel page — timeline directive |
| `/uses`, `/now` | Panel pages — gear list / status chips + live project cards |
| `/feed.xml`, `/sitemap.xml` | SEO feeds (Rust) |
| `/admin/*` | CMS |

---

## 7. MVP milestones — ✅ complete

| Phase | Delivers | Status |
|---|---|---|
| **0** | axum, config, tracing, Postgres, migrations, `/healthz` | ✅ |
| **1** | Renderer + `documents` schema + seed | ✅ |
| **2** | Public site — all core routes, search, feeds, responsive layout | ✅ |
| **2.5** | Admin auth + browser editor | ✅ (TipTap, multi-tab, file tree) |
| **2.7** | Newsletter subscribe + publish hook | 🔶 API done; real mailer pending |
| **3** | Docker + Caddy + CI/CD artifacts | 🔶 written; live deploy pending |
| **M1–M7** | React migration (ADR-013) | ✅ |

**You can write and publish today.** Remaining MVP gap: swap `LogMailer` for a real
provider and run one production deploy.

---

## 8. Suggested order from here

**Most of Phases 4–6 already shipped** (rich rendering, discovery, revisions,
scheduled publish, media library, comments UI, reactions, real SMTP newsletter —
see §2/§9 for the ✅/⬜ detail). What's actually left, roughly in order:

0. **v5 blog pages + family look** — see [BLOG-PAGES-PLAN.md](BLOG-PAGES-PLAN.md):
   align tokens/type/header with the apex and anneal, then series (2a/2b),
   archive, newsletter states, topic page, and like + GitHub-Discussions comments.
1. **Finish Phase 5's identity gaps** — WebAuthn/passkeys (flagship infosec
   feature) and conflict detection for concurrent edits.
2. **Finish Phase 4's discovery gaps** — dynamic OG images, SSRF-hardened link
   unfurl cards (both good infosec-adjacent writeups).
3. **Phase 7** — the ops showcase: OpenTelemetry → Prometheus/Grafana, a public
   status page, IaC (Terraform/Ansible), and the still-outstanding **verified
   first production deploy** — the last genuine MVP gap.
4. **Media pipeline** — S3-compatible storage + AVIF/WebP/`srcset`, since the
   `StorageBackend` port already exists for exactly this swap.
5. **Phase 8+** — Wow features (WASM playground, live demos, `/colophon`, digital garden).
6. **Technical debt, whenever it's blocking rather than by schedule** — the
   hexagonal refactor and `globals.scss` split are done (see §13 "Known gap");
   remaining lower-priority items are `noUncheckedIndexedAccess`, splitting
   oversized components, and the ratelimit trusted-proxy allowlist.

---

## 9. Post-MVP: the over-engineering plan

> **Goal:** turn the portfolio into a "how did one person build this" showcase —
> and **master full-stack** doing it solo.

**Philosophy:**

1. **Rust where it teaches** — render pipeline, auth, email, search, SSRF-safe unfurl, WASM snippets compiled server-side.
2. **React where velocity wins** — editor UX, interactive demos, graph viz, theme builder.
3. **Frictionless tools for undifferentiated heavy lifting** — Caddy (TLS), giscus (comments v1), then rebuild as learning projects.
4. **One new stack layer per phase** — cumulative mastery.

Difficulty: ★ easy · ★★ moderate · ★★★ deep. Items marked **✅** are already shipped.

---

### Phase 4 — Reading & content experience ★

*Theme: make the blog itself world-class.*

| Feature | Status | Notes |
|---|---|---|
| TOC + scroll-spy (panel pages) | ✅ | `DocInteractive`, `useScrollSpy` |
| Reading progress bar | ✅ | Posts, CMS projects, case studies — not `/about` |
| Copy-code buttons | ✅ | `DocInteractive.tsx` (`navigator.clipboard.writeText`) |
| Callouts / asides / timeline | ✅ | Directives + TipTap insert bar |
| **Mermaid** diagrams | ✅ | `:::mermaid` directive → client-rendered via the `mermaid` package |
| **KaTeX** math | ✅ | `:::math` directive → `.math-block[data-math]`, `$…$` in a sentence → `[data-math-style]`; client-rendered via `katex` |
| Footnotes as Tufte sidenotes | ✅ | comrak `footnotes` extension + `.sidenote`/`.sn-toggle` CSS |
| Code filename + line highlight | ✅ | syntect classed-span pipeline sets `.code-line`/`.ln`/filename metadata (see ADR-020) |
| Real terminal output (`​```ansi`/`​```terminal`) | ✅ | Real SGR parsing (`ansi-to-html`), colors resolve through theme tokens — see 2026-07-20 changelog entry |
| **Cmd-K palette** | ✅ | Instant search + nav |
| Tag landing pages `/tags/:tag` | ✅ | `app/tags/[slug]/page.tsx` |
| Series navigation | ✅ | `/series`, `/series/:slug`, prev/next wired in `api/content.rs` |
| Related posts | ✅ | `repo::get_related_posts`, surfaced in `DocArticle`'s Related section |
| Dynamic **OG images** | ⬜ | `resvg` / `image` — per-post social cards |
| JSON Feed + per-tag feeds | ✅ | `feed_json`; `FeedQuery.tag` filters both Atom/RSS and JSON feed |
| Link unfurl cards | ⬜ | SSRF-hardened OG fetch — *great infosec writeup* |

**Stack:** extend `render.rs` directive registry; React embeds for Mermaid/KaTeX;
`resvg` in infra.

---

### Phase 5 — CMS depth & identity ★★

*Theme: own your auth and authoring stack.*

| Feature | Status | Notes |
|---|---|---|
| JWT admin + TipTap editor | ✅ | Multi-tab, file tree, pages folder |
| Draft / publish workflow | ✅ | |
| Theme presets (visitor) | ✅ | 7 DB-backed families + custom themes; `site_settings` key `site_theme` |
| **Revision history** | ✅ | `document_revisions` (snapshot-on-save, deduped, newest-50); History tab with line diff + non-destructive restore |
| **Scheduled publishing** | ✅ | `infra/scheduler.rs` — 30s-tick worker publishes drafts past `metadata.scheduled_for` |
| Autosave | ✅ | localStorage, restore-on-reopen (`EditorForm.tsx`) |
| Conflict detection | ⬜ | No version/etag check — two tabs editing the same doc can silently clobber each other |
| **Media library** | ✅ | Local disk + `media` table (original name/type/size), picker wired into the editor toolbar; S3/AVIF pipeline still ⬜ |
| **WebAuthn / passkeys** | ⬜ | `webauthn-rs` — flagship infosec feature |
| GitHub OAuth (optional) | ⬜ | Second login method |
| DB-backed **owner themes** | ✅ | `site_settings` (`site_theme` / `custom_themes` / `topic_colors` keys), not a dedicated `themes` table — admin two-pane theme editor saves to the API |
| Tiered visibility (patron drafts) | ⬜ | `visibility` column |

**Stack:** new migrations, `StorageBackend` port impl, `webauthn-rs`, TipTap media extension.

---

### Phase 6 — Engagement & community ★★

*Theme: make it two-way.*

| Feature | Status | Notes |
|---|---|---|
| Newsletter subscribe API | ✅ | |
| Double opt-in + send on publish | ✅ | Real SMTP `Mailer`; a dedicated provider HTTP API (Resend/SES) is still ⬜ but SMTP already works against those providers' SMTP endpoints |
| Comments | ✅ | GitHub Discussions, read and written on the post page (`docs/COMMENTS.md`); moderation on GitHub |
| **GitHub-backed comments** | ⬜ | Planned: replaces self-hosted comments with a GitHub Discussion per post — see [BLOG-PAGES-PLAN.md](BLOG-PAGES-PLAN.md) §2g (supersedes the earlier "giscus not needed" call) |
| Reactions (clap/emoji) | ✅ | `reactions` table, deduped per client-generated reactor id |
| Webmentions (IndieWeb) | ⬜ | Receive + display under posts |
| Guestbook | ⬜ | `/guestbook` kind=page or separate table |

---

### Phase 7 — Observability, analytics & infra ★★★

*Theme: your infosec/ops playground.*

- **Privacy-first analytics** ✅ — self-hosted, no cookies: `request_logs` +
  `page_views` tables, `AnalyticsDashboard.tsx` (~870 LOC) in admin.
- **Security hardening** ✅ (mostly) — CSP Report-Only + `/api/csp-report`
  endpoint, `security.txt`, rate limiting (`infra/ratelimit.rs`), `cargo audit`
  in CI, release-mode `JWT_SECRET` guard, origin-scoped CORS. Still ⬜: signed
  images, enforcing CSP (currently Report-Only, not blocking), a trusted-proxy
  IP allowlist for the rate limiter (see `docs/ARCHITECTURE.md` §13 "Known gap").
- **OpenTelemetry → Prometheus** ✅ — `/metrics` (axum-prometheus) + OTLP/gRPC
  trace export (`OTEL_EXPORTER_OTLP_ENDPOINT`, no-op if unset); JSON logs in
  release + per-request correlation id; `login`/`save`/`render` instrumented
  as spans (ADR-023). Still ⬜: **Grafana** dashboards, a public **status page**.
  `docker-compose.observability.yml` runs Prometheus/Grafana/an OTel collector
  as opt-in infra alongside the main stack — see `docs/INDEX.md`.
- **IaC** ⬜ — Terraform + Ansible; staging env; backup restore drills.
- **Verified production deploy** ⬜ — run the existing compose on VPS; document in INDEX.

*Write about all of this — meta content for an infosec blog.*

---

### Phase 8 — Interactive showcases ★★★

*Theme: portfolio that demonstrates skill.*

- **Rust WASM playground** — runnable snippets in posts (compile in browser or pre-built WASM).
- **Live project demos** — animated architecture diagrams, live metrics in case studies.
- **Dev-life integrations** — GitHub activity, WakaTime, "now playing", build badges on `/now`.
- **NotiQ block library** for CMS projects — `:::cards`, `:::matrix`, `:::tabs`, `:::accordion` (static case studies already hand-built; generalize as directives).
- **PDF resume generator** from DB content.

---

### Phase 9 — Real-time & social web ★★★

- WebSockets/SSE — live visitor count, live reactions, real-time comments.
- **POSSE** — auto-syndicate publishes to Mastodon / Bluesky / dev.to.
- Optional **ActivityPub** — follow the blog from Mastodon.

---

### Phase 10 — Intelligence layer ★★★

- **pgvector** semantic search + "ask my blog" RAG chatbot.
- Embedding-based related posts ✅ — `/discover`, shipped 2026-08-08 (ADR-033), with
  per-request recall@k measured against an exhaustive scan.
- AI TL;DR, auto-tagging, generated OG art.
- Optional i18n.

---

### Phase 11 — Infosec specialization ★★

*Your niche — lean in.*

- CTF writeup system — spoiler reveals, challenge metadata, flag hints.
- Embedded mini-challenges (sandboxed puzzles on the site).
- `/security` page, PGP key, signed posts, "how this site is secured" meta post.
- Nested wiki/book chapters (`Kind::Wiki`, ADR-024) — ✅ shipped 2026-07-17.
  GitBook-style docs (`/wiki/[book]/[slug]`) for bug-bounty/hacking-trick
  references, with a persistent tree sidebar and admin tree editor
  (`/admin/wiki`). See `docs/CHANGELOG.md`.

---

### Phase 12 — Performance, PWA & maturity ★★

- Edge caching, ETags, Brotli, `srcset`, View Transitions API, Lighthouse 100s.
- PWA — offline reading, installable, service worker.
- WCAG audit, keyboard nav (`j/k` posts, `?` shortcuts overlay).
- Promote to **Cargo workspace** crates when boundaries stabilize.

---

### Phase 13 — Digital garden ★★

- `[[wiki links]]` ✅, backlinks ✅ (shipped 2026-08-08, ADR-032); hover link previews ⬜.
- Force-directed graph view (`/graph`) ✅ — shipped 2026-08-08, ADR-032.
- Growth stages 🌱→🌳 ⬜, `note` kind ⬜, MOC index pages ⬜.

---

### Phase 14 — Reader delight ★★

- Reader prefs (font, width, focus mode, scroll restore).
- Listen-to-article (TTS), highlight-to-share quotes.
- Interactive explorables (Ciechanowski-style), micro-interactions.
- **In-browser terminal** — `ls posts`, `cat about` (NotiQ aesthetic).
- **curl-friendly** — `Accept: text/plain` → ASCII version of pages.

---

### Phase 15 — Colophon & personal pages ★

- `/colophon`, `/changelog`, `/bookshelf`, writing-stats dashboard.
- Image power-blocks — before/after slider, lightbox, blurhash.

---

### Full-stack mastery map

| Layer | Phases | You'll have built |
|---|---|---|
| Data | 0–1, 5, 10, 13 | Postgres, migrations, FTS, revisions, pgvector, graph indexes |
| Backend | 0–7, 11 | axum API, render directives, auth, email, SSRF-safe unfurl |
| Frontend | 2, 4–6, 8, 14 | Next.js SSR, TipTap, theming, interactive demos |
| Real-time | 9 | WebSockets, SSE, federation |
| AI | 10 | RAG, embeddings, streaming LLMs |
| DevOps | 3, 7 | Docker, Caddy, Terraform, CI/CD, observability |
| Security | 5, 7, 11 | JWT → passkeys, CSP, sandboxing, CTF UX |

---

### Phase 16 — Corpus intelligence (from the Marginal roadmap) ★★★

Ideas lifted from `~/projects/marginal`'s Phase 21 (*Related Content*) after checking
which ones this project can actually reach. The filter was simple: **every item here
runs on the two things we already built** — `domain::graph` (four ranked edge kinds,
ADR-032) and the pgvector index behind `/discover` (ADR-033). Nothing below needs a new
store, a new service, or a schema change beyond one optional cache column.

Marginal's other tracks are deliberately **not** here: CRDT collaboration, session
routing, sagas, an API gateway, `wasmtime` plugins, spaces/RBAC and k8s all assume
multiple services and multiple authors. This is a single-author modular monolith on one
box (§13 *Avoid*), and comments, reactions, notifications, newsletter and analytics are
already shipped.

| # | Feature | Algorithm | New UI? | Size |
|---|---|---|---|---|
| 1 | **PageRank node ranking** ✅ | Power iteration, damping, dangling-node handling | No — `/graph` sizing | S |
| 2 | **β₁ structural stat** ✅ | `edges − nodes + components` | No — `/graph` legend | XS |
| 3 | **Semantic six degrees** ✅ | Weighted Dijkstra over links + similarity edges | No — a trace mode on `/graph` | M |
| 4 | **Reading order** ✅ | Topological sort over explicit edges | No — a mode on `/discover` | S |
| 5 | **Minimum reading set** ✅ | Greedy set cover over 1-hop neighbourhoods | No — same mode | S |
| 6 | **Bridge suggestions** | Union-Find components + top-k cross-pairs | No — admin panel | M |
| 7 | **Near-duplicate warning** | Cosine over existing embeddings | No — editor diagnostics | S |
| 8 | **Generated OG cards** | TextRank (= #1 on a sentence graph) | No — build step + `og:image` | M |

#### 1–2. PageRank and β₁ — start here

`GraphNode.degree` sizes the graph today. Degree says *many things touch this*; PageRank
says *important things touch this* — a summary linked from three hubs should outrank a
stub linked from ten. Pure functions in `domain::graph`, no IO, unit-testable against a
hand-built graph, and #8 reuses the same iteration on a sentence graph.

Convergence is a property to **check, not assume**: iterate until the L1 delta settles,
and handle dangling nodes (a page with no outbound links is a rank sink) or the result
converges to something useless.

β₁ (`edges − nodes + components`) is one line and gives `/graph` a real structural
number — how many independent loops the corpus has — beyond "47 pages, 105 connections".

#### 3. Semantic six degrees — the flagship

*"How are these two pages connected?"*, answered even when no chain of links exists.
Augment the link graph with similarity edges, then shortest-path it. **Weight it**: an
explicit link costs 1, a semantic edge costs more as the embeddings diverge. Unweighted
threshold edges densify the graph until everything is two hops apart and the answer
stops being interesting.

This is the best fit on the list — it needs *exactly* the two things this project has and
nothing else, and it is arguably more natural here than in Marginal: a published,
cross-referenced body of writing is something a reader traverses, where a private
notebook is not. It also earns Dijkstra, which nothing else here justifies (today's graph
is unweighted, so BFS suffices).

#### 4–5. Reading order + minimum reading set — a second mode on `/discover`

**No new route.** `/discover` is already a three-pane shell — picker, results, and a
panel explaining the method — which is exactly this feature's shape. It is also already
the "how do these relate" surface, so a reader who wants *"what should I read before
this?"* is in the right place rather than needing to know a second page exists.

Set cover picks **which** pages, topological sort picks the **order**:

- *"New to Rust here? These six posts cover it."* — greedy set cover over link-graph
  neighbourhoods (a page covers itself plus its 1-hop links). Exact set cover is NP-hard;
  greedy is provably within ln(n) of optimal.
- *"Read them in this order."* — topological sort over **explicit edges only**.

Marginal flags edge inference as the weak link — *"more central means more foundational"*
is a guess, since a hub is as likely to be a summary you read last. **That objection is
weaker here**: series `part` numbers and wiki chapter order are already real, authored
prerequisite edges. Use those plus wikilinks, break ties by PageRank, and label in the UI
which pages were ordered by dependency and which by heuristic.

#### 6–7. Authoring aids — admin only, no public surface

- **Bridge suggestions**: *"these clusters are semantically close and share no links"* —
  Union-Find does double duty as the component detector and, if we ever want the one-shot
  "connect the whole corpus" action, the cycle check inside Kruskal's. Inline suggestions
  are just top-k cross-component pairs, i.e. a sort; MST is only correct for the one-shot
  framing.
- **Near-duplicate warning** while writing: *"you have written this already"*.
  ⚠ **Do not copy Marginal's SimHash + LSH here.** LSH exists to dodge an O(n²)
  comparison across *thousands of blocks*; at ~50 documents that is ~1,200 comparisons —
  free. Use a direct cosine scan over the embeddings we already store, and revisit LSH
  only if the corpus reaches thousands. Marginal needs the machinery; we would be
  importing the cost without the problem.

#### 8. Generated OG cards

A poster per post — title, a few extracted sentences, its nearest links. **TextRank is
PageRank on a sentence graph**, so this is #1's code in a second domain rather than a new
algorithm. Today `social image (OG)` only falls back to the cover image.

#### Correctness tooling worth stealing regardless

Independent of the features above, and cheap:

- **`cargo-mutants`** — §Testing is explicitly *quality over quantity*; this is the only
  tool that grades the **suite** rather than the code, which is the obvious next question
  for a project that writes few, deliberate tests.
- **Doctests on `domain` public items** — one CI line, and documentation that cannot rot.
- **`cargo-deny` / `cargo-audit`** — licences and advisories; the cheapest real security
  work available.

---

## 10. Reference — detailed capability matrix

> **Note:** Sections **11–14** below retain the original deep-dive reference
> (capability matrix, DevOps tiers, hexagonal patterns, inspiration links).
> Stack names there (Leptos, maud, HTMX, tower-sessions) predate **ADR-013** —
> read them as **Next.js + Rust JSON API** equivalents. The *patterns* (ports,
> directives, theming tokens) are unchanged.

**Quick pointers:**

- Rich content matrix → §11
- Theming system detail → §11 (presets ✅ in Phase 2; DB-backed owner themes ✅ shipped in Phase 5)
- NotiQ block library → §11 (case studies ✅ static; directives → Phase 4/8)
- DevOps tiers → §12 (Tier 1 artifacts ✅; Tier 2 → Phase 7)
- Hexagonal / ports → §13 (implemented in `backend/src/{domain,infra,api}`)
- fasterthanlime / Josh Comeau inspiration → §14

---

## 11. Rich content & authoring — capability matrix

Explicit feature requests mapped to phase, approach, and tech. **Markdown stays
the canonical source** (stored in Postgres); every richer feature is a markdown
extension, an embed, or an editor block that *serializes back to markdown*.

| Capability | Phase | Approach / tech |
|---|---|---|
| **Markdown (GFM)** | 1 ✅ | `comrak` — body in editor; rendered on save. |
| **Code snippets** | 1–2 ✅ | `syntect` highlighting; copy button, filename, line highlight → 4. |
| **Directives / blocks** | 2–4 ✅ | `:::timeline`, `:::eyebrow`, featured slots, `:::mermaid`, `:::math` all ✅. |
| **Diagrams** | 4 ✅ | Mermaid client-side (`:::mermaid`) ✅; optional D2 server → SVG still ⬜. |
| **Images** | 4–5 🔶 | Upload + DB-tracked media library ✅ (local disk); object storage/AVIF/WebP/`srcset`/lightbox ⬜. |
| **Video** | 4–5 ⬜ | oEmbed + self-hosted `<video>`. |
| **Media library** | 5 🔶 | `media` table + editor picker ✅; S3-compatible + dedupe-by-hash ⬜. |
| **WYSIWYG editor** | 2.5 ✅ | TipTap markdown mode; upgrade to full WYSIWYG-serializes-to-md. |
| **Fast search** | 4 ✅ → 10 | Postgres FTS + Cmd-K ✅; pgvector semantic search. |
| **Tags** | 1–2 ✅ | DB + filter + `/tags`, `/tags/:slug` landing pages ✅. |
| **Comments** | 6 ✅ | API + public UI + admin moderation queue ✅; giscus not needed. |
| **Theming** | 2 ✅ → 5 ✅ | CSS vars; 7 DB-backed families + custom themes + per-topic fixed hex ✅. |
| **Responsive reading** | 2 ✅ | Panel rails, mobile nav, scrollable code. |

### Theming system (custom + saved themes)

A theme = named map of CSS token values. 7 built-in families (each dark/light variant)
ship in SCSS; custom owner themes persist in `site_settings.custom_themes` (Phase 5,
shipped) via the admin two-pane theme editor, not a dedicated `themes` table. Per-topic
accents are a fixed hex per topic (`site_settings.topic_colors`), not derived from the
active theme — a topic's color is its identity, constant across every palette. Layering:
session override (navbar picker, this tab only) → per-page-family override
(`site_settings.site_theme.family_overrides`) → site default → visitor system preference
(when the family's mode is `auto`).

### WYSIWYG decision (locked)

**Shipped:** TipTap with markdown serialization + live preview panels.
**Next:** slash commands, drag-drop media, dual raw/WYSIWYG toggle (Phase 5).

### End-goal: block/directive registry

The `Renderer` is a registry — each rich type is a handler. Editor insert bar emits
directives; render pipeline consumes them. **SSRF-safe link unfurl** is a deliberate
infosec showcase (allowlists, timeouts, no private-IP fetch).

### Project case-study system

Static pages (NotiQ, genuine.dev, db-labs) prove the design. **Phase 4/8** generalizes
NotiQ blocks (`:::cards`, `:::matrix`, `:::tabs`, `:::accordion`) as directives so
CMS projects can compose case studies without bespoke React per project.

---

## 12. DevOps & CI/CD

Two tiers: **Tier 1 (MVP)** — CI fmt/clippy/test, Docker images, compose deploy ✅ artifacts written.
**Tier 2 (Phase 7)** — Terraform, Ansible, canary, SBOM, restore drills.

Local: `just dev` · `just ci-local` · `just seed-refresh` after directive edits.

---

## 13. Architecture & extensibility — patterns & principles

Hexagonal layout — dependencies point inward. Ports at known seams:

| Port | MVP impl | Future |
|---|---|---|
| `ContentRepository` | Postgres ✅ | read replica |
| `Renderer` | comrak+syntect ✅ | + Mermaid/KaTeX/unfurl |
| `StorageBackend` | local FS 🔶 | S3/MinIO |
| `SearchBackend` | Postgres FTS ✅ | pgvector, Meilisearch |
| `AuthProvider` | JWT + argon2 ✅ | WebAuthn, OAuth |
| `Mailer` | LogMailer 🔶 | Resend/SES |
| `ThemeProvider` | `site_settings` (families/custom themes/topic colors) ✅ | — |

### Known gap: full hexagonal refactor — ✅ closed 2026-07-19

`backend/src/app/` used to hold only `ports.rs` — no real use-case layer — and
`AppError` (`error.rs`) spanned all layers via `#[from] sqlx::Error`, so `domain`
transitively depended on `sqlx` types through the shared error enum. A 2026-07
codebase audit (security/quality pass) flagged this but scoped it out as a full
refactor, not a quick fix. Closed in one pass:

1. ✅ `app/document_use_cases.rs` — `SaveDocument`/`DuplicateDocument` extracted
   out of `api/admin.rs`'s handler bodies, taking ports as constructor args.
2. ✅ `domain::DomainError` (no `sqlx` dependency) — domain validation now
   returns it directly; `app`/`infra` convert into `AppError` at the boundary
   via `From<DomainError>`.
3. ✅ `ContentRepository::{get_by_slug, get_published_by_slug, delete}` now take
   `&Slug`, not a bare `&str` — callers parse at the HTTP boundary (an
   unparsable slug just can't match a row, so it resolves to the same
   404/no-op the bare-`&str` version gave, not a new validation error).
4. ✅ `backend/tests/repo_integration.rs` — `testcontainers`-backed (spins up
   `pgvector/pgvector`, the same image the dev stack runs, and runs real
   migrations) covering filters, pagination, and FTS against a live Postgres.
5. ✅ `BIND_ADDR`/`JWT_SECRET`/`ADMIN_USERNAME`/`ADMIN_PASSWORD` consolidated
   into `Config`/`config::jwt_secret()` — `server.rs` and `api/auth.rs` no
   longer independently re-read `JWT_SECRET` with their own copy of the dev
   fallback literal.

Also deferred from the same audit, lower priority: split `frontend/styles/globals.scss`
✅ done 2026-07-19 (16 `@use` partials, byte-identical compiled CSS — see the
2026-07-19 changelog entry); enable `noUncheckedIndexedAccess` in
`tsconfig.json`; split oversized components (`EditorForm` ~970 LOC, `AnalyticsDashboard`
~870, the theme settings page ~780); add a trusted-proxy IP allowlist to
`infra/ratelimit.rs` (done in S1, ADR-090: trusted only from the private network).

Event bus (`DocumentPublished`, …) — start with `tokio::broadcast`, grow to outbox + worker.

Anti-patterns: no microservices, no trait with one impl and no roadmap, no infra types past adapters.

---

## 14. Inspiration — fasterthanlime-grade over-engineering

| Idea | Phase |
|---|---|
| Character asides (`:::bear-tip`) | 4 |
| Rich custom directives | 4 ✅ started |
| Server-side syntect + line annotations | 1 → 4 |
| Content-addressed assets | 5, 12 |
| Tiered/gated content | 5 |
| Strong series navigation | 4 |
| Live-reload authoring | dev → 9 |
| Streaming HTML | 12 |
| Observability as blog content | 7 |
| Self-hosted infra | 3, 7 |

Also: [joshwcomeau.com](https://www.joshwcomeau.com) (delight), [ciechanow.ski](https://ciechanow.ski)
(explorables), [maggieappleton.com](https://maggieappleton.com) (digital garden),
IndieWeb/webmentions, Tufte sidenotes.

**Highest-leverage next build:** Mermaid + KaTeX directives (Phase 4) — visible on
every technical post, forces a clean registry, and matches what readers expect from
a systems blog today.
