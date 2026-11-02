# Architecture — genuine.dev

The **living** architecture reference: decisions + diagrams, kept in sync with the
code at all times. Diagrams are [Mermaid](https://mermaid.js.org) (text-based, so
they're version-controlled and easy to keep current). **Last updated: 2026-07-12.**

> **Rule:** any change that affects structure, boundaries, ports, or the database
> schema updates this file in the *same* change — the diagram and the decision log
> are never allowed to drift from the code.

Scope below = **MVP** (Phases 0–3). Post-MVP additions (Phases 4–12) extend this
without changing its shape — new adapters behind existing ports.

---

## 1. System context (deployment)

```mermaid
flowchart TD
    visitor([Visitor]) -->|HTTPS| caddy
    owner([Owner / Admin]) -->|HTTPS| caddy
    caddy[Caddy: TLS + security headers] --> frontend
    caddy -->|/api · feeds| backend
    frontend[Next.js / React SSR] -->|/api SSR fetch| backend
    backend[Rust axum JSON API] --> pg[(Postgres)]
    backend -->|new-post emails| email[Email provider]
    backend -. backups .-> backup[(pg_dump → offsite)]
    backend -. "/metrics (docker-network only, not via Caddy)" .-> prometheus[(Prometheus)]
    backend -. "OTLP/gRPC, only if OTEL_EXPORTER_OTLP_ENDPOINT is set" .-> jaeger[Jaeger]
    prometheus -. scraped by .-> grafana[Grafana]
    jaeger -. queried by .-> grafana
```

**Split stack (ADR-013).** Single VPS, docker-compose: Caddy terminates TLS and
routes `/api`, `/feed.xml`, `/feed.json`, the per-topic feeds `/topics/{key}.xml|json`, the per-series feeds `/series/{slug}.xml|json`,
`/sitemap.xml`, `/healthz` to the
**Rust axum JSON API** (`backend/`), everything else to the **Next.js frontend**
(`frontend/`). Frontend SSR fetches the API server-side (`API_INTERNAL_URL`); the
browser calls it same-origin via Caddy. JWT auth. Postgres is the source of truth.

**Observability (ADR-023) is opt-in infra**, not part of the core stack: `/metrics`
and OTLP export exist in the backend always, but nothing scrapes/collects them
unless `docker-compose.observability.yml` is also run (see `docs/INDEX.md`).

> The hexagonal/ER/flow sections below describe the **backend** (`backend/`); its
> web adapter is the JSON API (`src/api/`, `ApiError`). The frontend is the separate
> Next.js app.

---

## 2. Internal architecture (hexagonal / ports & adapters)

Dependencies point inward. `domain` is pure; everything external is an adapter
behind a port (trait).

```mermaid
flowchart LR
    subgraph clients [clients]
        spa[Next.js / React SSR]
    end
    subgraph inbound [inbound adapter]
        web[web: axum JSON API · src/api · ApiError]
    end
    subgraph core [core]
        app[application: use cases]
        domain[domain: entities · value objects · invariants]
    end
    subgraph outbound [outbound adapters]
        repo[ContentRepository → sqlx]
        render[Renderer → crates/render: directive parser + comrak + syntect]
        auth[auth → argon2 + JWT]
        mailer[Mailer → email provider]
        storage[StorageBackend → local disk]
    end
    spa -->|/api| web
    spa -. admin editor loads .-> wasm[crates/render-wasm: same crate, no syntect]
    web --> app
    app --> domain
    app -. ports .-> repo
    app -. ports .-> render
    app -. ports .-> auth
    app -. ports .-> mailer
    app -. ports .-> storage
    repo --> pg[(Postgres)]
    mailer --> provider[Email provider API]
    storage --> uploads[(uploads dir · /uploads)]
```

The **web adapter is the axum JSON API** (`src/api/`); handlers stay thin and
return `ApiError` (which implements `IntoResponse` → status + JSON). The Next.js/
React frontend (separate app) consumes it — SSR fetches server-side, the browser
calls it same-origin via Caddy.

**Ports (traits) defined at known seams** — one impl now, a planned second later:
`ContentRepository`, `Renderer`, `AuthProvider`, `Mailer`, `StorageBackend`
(local disk → object storage later) (+ post-MVP: `SearchBackend`, `ThemeProvider`).
`domain` must not import `infra`.

**The renderer is its own crate** (`backend/crates/render`, no IO), linked natively by the API and
compiled to WASM by `crates/render-wasm` for the admin editor. Syntax highlighting is its `highlight`
feature (syntect + two-face); the WASM build turns it off. `render::editor` is the editor's codec:
Markdown → ProseMirror JSON (comrak + the directive parser), and the editor's document → Markdown
through a direct CommonMark writer. The editor sends its document as a compact control-character
stream (`lib/editor/wire.ts` ↔ `render::editor::from_wire`), not JSON.

---

## 3. Key request flows

**Publish/edit a post (owner, admin):**
```mermaid
sequenceDiagram
    actor Owner
    Owner->>SPA: write + Save (React admin)
    SPA->>API: POST /api/admin/docs (Bearer JWT)
    API->>Renderer: render(markdown)
    Renderer-->>API: body_html + reading_min + diagnostics
    API->>ContentRepository: upsert(document)
    ContentRepository->>Postgres: INSERT / UPDATE
    API-->>SPA: 204 No Content
```

**Read a post (visitor, public):**
```mermaid
sequenceDiagram
    actor Visitor
    Visitor->>SPA: GET /blog/:slug
    SPA->>API: GET /api/posts/:slug (SSR fetch)
    API->>ContentRepository: get_published_by_slug
    ContentRepository->>Postgres: SELECT
    ContentRepository-->>API: Document (body_html precomputed)
    API-->>SPA: JSON
    SPA-->>Visitor: SSR HTML
```

Rendering happens **on save**, not on read — the public path just serves stored
`body_html`.

---

## 4. Data model (ER — MVP)

```mermaid
erDiagram
    documents ||--o{ document_tags : "tagged"
    documents ||--o{ document_code_blocks : "holds"
    series |o--o{ documents : "orders parts (ADR-050)"
    subscribers ||--o{ subscriber_series : "follows (ADR-053)"
    series ||--o{ subscriber_series : "followed by"
    tags ||--o{ document_tags : "labels"
    documents ||--o{ comments : "receives"
    documents ||--o{ document_revisions : "versioned"
    documents ||--o{ document_changes : "what changed"
    documents ||--o{ reactions : "reacted to"
    documents ||--o{ document_embeddings : "chunked + embedded (RAG, ADR-026)"
    documents ||--o{ document_links : "links out via [[wikilink]] (ADR-032)"
    documents ||--o{ review_links : "shared for review (ADR-058)"
    review_links ||--o{ review_comments : "collects"
    documents ||--o{ discover_question_asks : "nearest page of a reader's question (ADR-061)"

    documents {
        uuid id PK
        text slug UK
        text kind "post | page | wiki"
        text title
        text summary
        text body_markdown
        text body_html "rendered on save"
        int reading_min
        text status "draft | scheduled | published (check)"
        text cover_image
        jsonb metadata "per-kind extras; topic key in metadata.topic"
        uuid series_id FK "null unless a series part"
        int series_part "1-based, unique and gapless per series"
        text series_label "optional short name of the part in its series"
        timestamptz published_at "set iff published (check)"
        timestamptz scheduled_at "set iff scheduled (check)"
        timestamptz created_at
        timestamptz updated_at
        text search_text "the page's prose as a reader sees it, rendered on save"
        tsvector search_tsv "weighted: title A, summary B, search_text C"
    }
    series {
        uuid id PK
        text slug UK "from the name"
        text name
        text description
        text status "in_progress | complete"
        text_arr planned_parts "announced, not written"
        jsonb outcomes "outcome cards, domain::SeriesOutcome (ADR-053)"
        text completion "the completion card's sentence (ADR-066)"
    }
    topics {
        text key PK "matches documents.metadata.topic"
        text label
        text color "#rrggbb"
        text description
        text cover "rust | dist | sec | db | sys"
        text_array start_here "post slugs, at most 3 (0029)"
    }
    document_code_blocks {
        uuid document_id FK
        int position
        text language
        text filename
        text code "pg_trgm index; searched by substring"
    }
    tags {
        uuid id PK
        text slug UK
        text name
        text accent "per-topic color; null = brand green"
    }
    document_tags {
        uuid document_id FK
        uuid tag_id FK
    }
    document_links {
        uuid from_document_id FK
        text to_slug "target by SLUG, not FK — a forward link to an unwritten page is valid"
        text label "what the reader sees; names an edge whose target has no row yet"
    }
    seeded_items {
        text key PK "document:<slug> or series:<slug> (ADR-065)"
        timestamptz seeded_at
    }
    discover_question_asks {
        text question_key PK "domain::search::question_key"
        text visitor_hash PK "daily-rotating, same as page_views"
        date asked_on PK
        text question "latest wording is shown"
        text nearest_slug "by SLUG; only a published page is recorded"
        timestamptz asked_at
        boolean is_demo "seeded demo row (ADR-067)"
    }
    document_embeddings {
        uuid id PK
        uuid document_id FK
        int chunk_index
        text chunk_text
        vector_1024 embedding "pgvector, HNSW cosine index"
        text model "embedding model used — filters retrieval"
        timestamptz created_at
    }
    users {
        uuid id PK
        text username UK
        text password_hash "argon2"
        timestamptz created_at
    }
    subscribers {
        uuid id PK
        text email UK
        text status "pending | confirmed"
        text token "confirm / unsubscribe"
        timestamptz token_expires_at "24 h after the link was issued"
        bool all_posts "false = follows series only"
        text_array topics "null = every post; else only these topics (0026)"
        timestamptz created_at
        timestamptz confirmed_at
    }
    subscriber_series {
        uuid subscriber_id FK "cascade on unsubscribe"
        uuid series_id FK
        timestamptz created_at
    }
    ai_calls {
        bigint id PK
        text feature "rewrite | continue | ask | passages | embeddings | connection-test"
        text label "what the call was for, 80 chars"
        bigint input_tokens
        bigint output_tokens
        double cost_usd "null when the provider reports no price"
        timestamptz created_at
    }
    link_checks {
        text url PK "an external link in a published page (ADR-060)"
        int status "HTTP status, null when no answer"
        text error
        timestamptz checked_at
    }
    crate_versions {
        text name PK "a crate a published Cargo.toml block pins"
        text latest "newest stable on crates.io"
        timestamptz checked_at
    }
    review_links {
        uuid id PK
        text token UK "random v4, the only secret"
        uuid document_id FK "cascade"
        bool can_comment
        timestamptz expires_at
        timestamptz revoked_at "null while not revoked"
        timestamptz created_at
        bigint views "reviewer opens (0053)"
        timestamptz expiry_reminded_at "owner warned once (0054)"
    }
    review_comments {
        uuid id PK
        uuid link_id FK "cascade"
        text anchor "quoted passage, empty for the whole draft"
        text body
        text author_name "a reviewer's name, or the site's for the owner"
        bool from_owner
        timestamptz resolved_at
        timestamptz created_at
    }
    comments {
        uuid id PK
        uuid document_id FK
        text name "display-only; no auth"
        text body
        timestamptz created_at
        boolean is_demo "seeded demo row (ADR-067)"
    }
    glossary_terms {
        uuid id PK
        text term "unique, case aside"
        text definition
        timestamptz created_at
        timestamptz updated_at
    }
    document_changes {
        uuid id PK
        uuid document_id FK "cascade"
        date noted_on "the day the note shows under"
        text note "one line, domain::ChangeNote (ADR-068)"
        timestamptz created_at
        uuid revision_id FK "set null; revision the note describes (ADR-087)"
        uuid base_revision_id FK "set null; revision it changed from"
    }
    document_revisions {
        uuid id PK
        uuid document_id FK
        text title
        text summary
        text body_markdown
        text cover_image
        text status
        jsonb metadata "snapshot"
        timestamptz created_at
    }
    request_logs {
        bigserial id PK
        timestamptz occurred_at
        text method
        text path
        smallint status
        int latency_ms
        text ip_masked "coarsened, not identifying"
        boolean is_demo "seeded demo row (ADR-067)"
    }
    page_views {
        bigserial id PK
        timestamptz occurred_at
        text path
        text referrer_class
        text referrer_host
        text device
        text country
        text visitor_hash "daily, non-identifying"
        int read_ms
        uuid view_id "pairs the open and close reports"
        smallint depth "0, 25, 50, 75 or 100"
        boolean is_demo "seeded demo row (ADR-067)"
    }
    notifications {
        uuid id PK
        text kind
        text title
        text body
        text href
        text document_slug
        timestamptz read_at
        timestamptz created_at
        boolean is_demo "seeded demo row (ADR-067)"
    }
    reactions {
        uuid id PK
        uuid document_id FK
        text kind
        text reactor "client-generated id, not identifying"
        timestamptz created_at
        boolean is_demo "seeded demo row (ADR-067)"
    }
    media {
        uuid id PK
        text url UK
        text original_name
        text mime
        bigint byte_size
        timestamptz created_at
    }
    site_settings {
        text key PK
        jsonb value
        timestamptz updated_at
    }
    ai_conversations ||--o{ ai_messages : "contains"
    ai_conversations {
        uuid id PK
        text title
        timestamptz created_at
        timestamptz updated_at
    }
    ai_messages {
        uuid id PK
        uuid conversation_id FK
        text role "system | user | assistant"
        text content
        timestamptz created_at
    }
```

`users` is the single-owner admin (Phase 2.5). `subscribers` powers the MVP
newsletter (double opt-in + email-on-publish, Phase 2.7). `comments` are
unauthenticated, flat (no threading), and cascade-deleted with their document
(Phase 4, migration `0004`). `document_revisions` snapshot the document on every
admin save (deduped, newest-50 retained) for the editor's version history
(Phase 5, migration `0006`); they cascade with the document. Auth is **stateless
JWT** (`jsonwebtoken`, HS256, 7-day expiry) — there is no server-side session
store. `notifications` are admin-only alerts (migration `0005`). `reactions` are
anonymous per-post emoji reactions, deduped per client-generated reactor id
(migration `0008`). `media` records metadata for every upload — the stored
filename on disk is a random UUID that leaks nothing, so this table is the only
way to recover a file's original name/type/size (migration `0009`).
`site_settings` is a key/JSONB table for owner-wide config that must reach every
visitor, not just the browser that set it: `site_theme` (the default theme family,
the families readers may pick, animated accent words; ADR-056), `site_layout` (reading
column, index-page and rail widths, which rails a post shows; ADR-056), `navigation` (the header's areas in
order with visibility and labels, plus optional header widgets; `domain::NavigationSettings`),
`site_fonts`
(UI/coding font choice, ligatures — read before first
paint by the boot script, same as `site_theme`), `home_featured` (the ordered slugs Home features, ADR-088), `site_profile` (brand text, the footer tagline,
logo/favicon URLs, toggleable social links, the comments feature flag), and
`ai_settings` (provider/model/API-key/base-url for `AiProvider` — admin-only
both directions, unlike the others, since nothing here is needed to render a
public page) (migration `0010`), and `ai_features` (which AI features are on, the
monthly spend cap, whether the editor sends only the selection; ADR-056). `ai_calls`
logs every AI call's tokens and cost, which is what the cap is checked against
(migration `0024`). Every key above is read through
`CachedSiteSettingsRepository` (in-process moka cache in front of the Postgres
repo, invalidated on write) rather than hitting Postgres per request.
`ai_conversations`/`ai_messages` hold
persistent Cmd+K AI chat history — single-owner admin, so no per-user scoping,
just one flat recency-ordered conversation list; deleting a conversation
cascades its messages (migration `0012`). Further post-MVP tables
(`link_previews`, …) attach without reshaping the above — see ROADMAP §4/§11.

`Kind::Wiki` documents (nested GitBook-style books, e.g. security-research
notes) carry their tree placement in `metadata.wiki = {book, parent, order}`
— `book`/`parent` are slugs of other documents (`parent: null` marks a book
root; a root's own `book` equals its own slug), `order` is 1-based among
siblings sharing the same `parent`. No separate table and no recursive
query: nesting depth is just how long the `parent` chain runs, and both the
reorder write (`repo::set_book_order`, one atomic `jsonb_to_recordset`
update) and the read (`GET /api/wiki`, every published wiki page in one flat
query) stay non-recursive — `domain::wiki::shelve` groups the pages into books
and puts each book in depth-first reading order in Rust, so the frontend gets
books ready to draw and keeps no copy of the tree logic. A page's public
history (`GET /api/wiki/{slug}/history`) is read from `document_revisions`:
only versions saved while published count, and since revisions carry no
author note, `domain::history` labels each one against the one before it
(created, retitled, ± words, edited). This
mirrors `metadata.series = {name, part}`'s proven jsonb-first pattern one
level deeper (migration `0011` only adds a supporting expression index, not
a new table).

---

## 5. Decision log (ADRs)

Newest first. Status: ✅ accepted · ⏳ proposed · ⛔ superseded.

| # | Date | Decision | Status | Rationale |
|---|---|---|---|---|
| 088 | 2026-11-02 | **Home's featured articles are one ordered list in `site_settings.home_featured`, not a pin on each document** | ✅ | The owner wants to choose which articles are featured and their order (the first becomes the lead card). A per-document boolean has no order, and ordering by writing a rank into many documents would bump their revisions and isn't atomic. The list (`domain::FeaturedPosts`: unique valid slugs, at most 12) is the single record: Settings → Featured writes the whole list; the editor's "Feature on home" switch is sent with the save (`featured` in `SaveReq`, `EditDoc` returns it) and appends or removes one slug. Slugs never change once saved (a save is an upsert by slug), so a slug list can't go stale through renames; a slug whose post is unpublished or deleted is skipped on Home and shown as "not published" in Settings. Migration 0055 seeds the list from the existing `metadata.featured` pins; that key is left in place and no longer read. |
| 087 | 2026-11-02 | **"Show changes" diffs two pinned revisions; the changelog reads `document_changes`** | ✅ | A note's diff needs the document as it read before and after, but pruning keeps only the newest 50 autosaves. Migration 0050 adds `document_changes.revision_id` / `base_revision_id` and `document_revisions.pinned`; adding a note pins the latest revision and a base (the previous note's revision, else the revision current at publication) and pruning skips pinned ones; deleting a note unpins what nothing else references. `domain::diff_paragraphs` (crate `similar`) splits markdown into paragraphs (a blank line inside a code fence does not split), word-diffs paragraphs edited in place, and caps at 40 hunks. `GET /api/changes/{id}/diff` is public for published documents and 404s when no pair was kept (older notes have `has_diff: false`, so no button). Reader highlights are matched on the client by quote text, since they live only in the browser. The public changelog is `GET /api/changes` (published posts and TILs, newest first, optional `topic`, keyset cursor on `(created_at, id)` from index 0051 so inserts do not shift pages), `/changelog` and `/changelog.xml`; no new table. The plan's `/content/{slug}/changes/{id}/diff` path became `/changes/{id}/diff` because the note id is already unique. |
| 085 | 2026-11-02 | **Backup history lives in `backup_runs`, reported by the host scripts through a token-guarded ops endpoint; the restore check runs in its own throwaway container** | ✅ | Dumps run on the VM, outside the app, so the app cannot observe them; the scripts POST each outcome to `/api/ops/backups` (and the restore result to `.../{id}/restore-check`) with a shared secret `OPS_TOKEN` instead of a JWT, since a cron job has no sign-in. Unset or shorter than 16 characters, the endpoints refuse everything. A failed dump, a failed restore, or a dump over twice the recent median (and over 30 s) raises a notification (`backup_failed`, `backup_restore_failed`, `backup_slow`). The restore check uses the `restore-check` compose profile: a separate pgvector container on tmpfs with no link to the real data, started and removed by `scripts/restore-check.sh`; it loads with `ON_ERROR_STOP`, requires non-empty `documents` and `users`, and requires the newest applied migration to equal the checkout's newest migration file. Retention: 14 nightly plus the newest 8 Sunday dumps. This builds the local half of ADR-082; the offsite copy and its key stay with the owner's decision there. |
| 086 | 2026-11-02 | **The reading companion is the one public AI endpoint, so it is opt-in and reads the post server-side** | ✅ | `AiFeature::Companion` stays off until switched on (`enabled_opt_in`); the client names the post by slug and sends only a question and a selection, so no other text can reach the provider; spend is bounded by the monthly cap plus per-IP limits; answers stream as NDJSON. See [COMPANION.md](COMPANION.md). |
| 084 | 2026-11-02 | **Grammar checking lints extracted prose with typed placeholders for inline embeds** | ✅ accepted 2026-11-02 (placeholders and cached lint group built; WASM move, dictionary and per-rule switches not yet) | Today's extractor deletes inline code and atoms, so clean sentences warn ("Use  to run it"). Proposal: build runs from the editor tree (never raw Markdown), replace inline non-prose spans with noun placeholders while keeping an offset map, suppress article and agreement lints that touch a placeholder, add a personal dictionary and per-rule switches, and run the same Rust function in `render-wasm` and the backend. Go/no-go is the false-positive rate on the site's own posts (see IMPROVEMENT-PLAN.md §11). Fallback: lint only plain paragraphs and headings, skip sentences with embeds. **Spike result:** harper-core 3 does have `Document::new_markdown_default_curated` (pulldown-cmark; code and URLs are not linted), but it knows none of this site's syntax (wikilinks, `:::` directives, math, footnotes), so the WYSIWYG tab keeps option 3 (own extraction). The backend caches the curated lint group in a `OnceLock<Mutex<_>>`. |
| 083 | 2026-11-02 | **Replace native comments with webmentions and Bluesky replies** | ⏳ proposed | Native comments are paused. Proposal: verified mentions in a `mentions` table, moderated by the owner, no remote HTML rendered; the `comments` table stays but stops being written. Needs the owner's call (IMPROVEMENT-PLAN.md §6.3). |
| 082 | 2026-11-02 | **Backups get an offsite copy and an automatic restore check** | ⏳ proposed | Dumps exist but nothing proves they restore. Proposal: nightly dump, restore into a throwaway database with sanity queries, encrypted offsite copy; the owner picks the target and holds the key (IMPROVEMENT-PLAN.md §4.1). |
| 081 | 2026-11-02 | **Reader identity for synced highlights, notes and progress** | ⏳ proposed | Readers have no accounts today; reading data lives in `localStorage`. Options: subscriber magic link (recommended), anonymous device key, or stay browser-only. Nothing syncs until the owner decides (IMPROVEMENT-PLAN.md §5). |
| 080 | 2026-11-02 | **Runnable code blocks run in a separate runner service that owns the Docker socket; the API never does** | ✅ | The Extras board's Run button. A fence with `run="true"` gets a button; the API runs only the *published* source of the numbered block (never reader-typed code) by calling `crates/runner`, which starts a one-shot container (no network, read-only root, dropped capabilities, default seccomp, CPU/memory/pids/time/output caps, non-root) per request and streams stdout/stderr as NDJSON back through the API. Opt-in via the `runner` compose profile so a deploy never depends on it; the compose network is internal. Rejected: giving the API the socket (root on the host inside the process that parses the public internet), a long-lived shared interpreter container (state and escapes persist between readers), and in-browser WASM (no `rustc`/Go). Accepted risk: the runner holds the socket; see [RUNNABLE-CODE.md](RUNNABLE-CODE.md) for the threat model and the socket-proxy follow-up. |
| 079 | 2026-11-02 | **A TIL is a document of its own kind, not a flagged post** | ✅ | The Extras board's TIL is a feed of short notes that also sit on the graph. A `til` kind (no migration: `documents.kind` is plain text) gets the editor, publish and schedule, wikilinks, search and the graph for nothing, and every query that means "posts" is already `kind = 'post'`, so notes stay out of /writing, the home page, series, the sitemap's post list and the new-post email without a single exclusion to remember. A `metadata.til` flag on a post would have needed that exclusion in each of those places, and one miss would email subscribers a one-line note. A note lives at `/til/{slug}` (`public_path`), the list is `GET /api/til` (newest first), `/til.xml` and `/til.json` are its feeds (`FeedScope::Til`), and the Library has a TIL collection beside Pages. Notes have no series, reading rail or comments. |
| 078 | 2026-11-02 | **Glossary terms are their own table, matched in the reader's browser** | ✅ | The Extras board's glossary is an A–Z page plus a hovercard wherever a term appears. Migration 0040 adds `glossary_terms` (term, definition; one per term whatever its case), written from `/admin/glossary` (`domain::GlossaryEntry` folds whitespace and caps lengths). A term could have been a wiki page, but a definition is a sentence with no body, history or place in a book, so a page would carry fields it never uses. Finding terms in prose is done where the page is: after the article renders, `GlossaryTerms` walks its text nodes (skipping code, links, headings and the reader's highlights) and dots the first appearance of each term, so stored HTML never changes and a new term appears on every post at once with no re-render. Matching is whole-word and longest-first (`lib/glossary.ts`, tested). "Used in N posts" is counted by Postgres over published posts' markdown with the term's regex characters escaped and lookarounds for the word edges, so "C++" works. |
| 077 | 2026-11-02 | **The newsletter archive is the emails already queued, not a table of issues** | ✅ | The Extras board's "Every issue, on the web" needs a list of what was sent. Every new-post email is already an `outbox` row (ADR-057), so `GET /api/newsletter/issues` reads them: one issue per post, numbered by when its first row was queued, counted before dropping posts that are no longer published so an unpublished post leaves a gap rather than renumbering the rest. A separate `issues` table would be a second record of the same send, free to disagree with the outbox. The board's "61% opened" and "2 TILs" are left out: nothing tracks opens (it would take a tracking pixel in every email) and there are no TILs yet; each email is one post, so the card says "1 post · N min read". The outbox stores two payload shapes (a post snapshot with `path`, and the older `slug` and `title`); `outbox::new_post_slug_sql!` reads both, which also repairs the Library's "last issue", which only understood the older one. No migration. |
| 076 | 2026-11-02 | **A series downloads as an EPUB built on the server and a print view the browser saves as PDF** | ✅ | The Extras board's "A series as one download" has EPUB, PDF and Print. EPUB is a zip of XHTML, so `infra::epub` writes it with the `zip` crate and turns each part's stored `body_html` into XHTML with `scraper` (the HTML is already rendered, so no second render and nothing to keep in step with the reader). Scripts, buttons, images and inline styles are dropped: they need a browser or a network. A PDF library was the other option; it would add a heavy dependency and a second layout engine to keep matching the reading pages, so PDF and Print both open `/series/{slug}/print`, one book-style page printed through the browser's own dialog. The board's "62 pages" is left out because a page count is only known to the printer, and side notes are not turned into footnotes. |
| 075 | 2026-11-02 | **Live Analytics is a WebSocket fed by an in-process `LiveHub`, not polling or SSE** | ✅ | The owner socket for notifications already existed (JWT in the query string because browsers cannot set WebSocket headers), so the live feed copies that shape: the beacon and newsletter confirm `emit` a `LiveEvent` (path, country, referrer class, depth; no IP, no visitor id), and `api::analytics_live` forwards each as a frame plus a debounced snapshot of open pages and per-minute views read from `page_views`. Single instance, so no Redis; a restart just reconnects with backoff. The client closes the socket while the tab is hidden. Search queries are not stored, so they are not part of the feed. |
| 072 | 2026-11-02 | **A topic's colour is a theme slot, with an optional custom hex** | ✅ | The boards colour a topic with a theme token (`--c: var(--acc)`, `--vio`, `--bad`, `--grn`, `--fnc`), so it follows every theme, and show one custom colour with a contrast fix suggestion (Settings, "Systems · on Paper"). `topics.tone` (migration 0038, additive) holds the slot; `topics.color` becomes nullable and holds the override only. The seeded default hexes were cleared, since they were defaults and not the owner's choice; any other stored hex stays as the override. The layout emits `--t-<key>: var(--<tone>)` (or the hex), a post's accent scope reads it, and an unknown topic draws in `--dim` instead of a derived hue. The social card, which has no theme, resolves a slot in the genuine palette. Settings shows each topic's slot swatches and a Custom colour toggle; the AA check runs against the active theme for a slot and every pickable theme for a custom colour. Supersedes ADR-021. |
| 074 | 2026-11-02 | **⌘K grows a memory, fuzzy commands, plain-phrase filters and page-aware commands, all in the browser** | ✅ | What the owner found in the sentinel console's palette that fits a blog. **Frecency** (`lib/search/usage.ts`): opened documents and run commands are counted in `localStorage` with a two-week half-life; they head the empty palette as "Recent" and break ties between equally good command matches. It stays per browser, since a reader's habits are not site data. **Fuzzy commands** (`lib/search/fuzzy.ts`): label, then keywords and sub-line, then the trigram typo index; matched letters are highlighted. **Phrases** (`lib/search/intent.ts`): `>` limits to commands, `#tag` lists a tag, and "posts about rust this month" reads a kind and a window, shows "Read as…" and filters the index by `date`; it only acts on what it can name. **Commands know the page**: `commands.ts` offers contents, reading settings and Markdown-link copy on a readable page, author pages, settings sections and Open in editor when signed in, and Publish, Schedule, Unpublish, Preview and Save in the editor through `lib/editor/commands.ts` (one event the workspace listens for). Commands are grouped by section (`COMMAND_SECTIONS`). The dead `editor-ai-command` entries, which nothing listened to, are removed. Not ported from sentinel because they are sentinel's: hashes/decoders, snippets, quicklinks, clipboard history, working sets. |
| 073 | 2026-11-02 | **The seed refreshes a stale seed document the owner has not edited** | ✅ | Skipping every existing slug protected owner edits but also kept stale seed text for ever, so production still showed retired directives (`:::home-divider`, `:::featured-articles`) that render as raw text. `seeded_items.content_sha` (migration 0039) records the hash of the body the seed last wrote. A stored body that still hashes to it is untouched since, so a newer seed body replaces it; any other body is the owner's and stays. Rows seeded before the column have no hash and are decided by whether the document has any editor revision. An owner edit always wins; the worst case is a stale seed that stays. |
| 070 | 2026-11-02 | **Series is a Library collection over the series record; the old `/admin/series` page is gone** | ✅ | The Library board's rail has a Series card ("Order parts, write the description, mark complete"), so `/admin/series` now renders the Library with that collection instead of its own dnd-kit page (deleted, with `@dnd-kit/*`, its `series-mod-*` styles and the container helpers). The centre lists each series with its parts in reading order, then the posts in no series; a drop or an Alt+↑/↓ is one `PUT /admin/series/{slug}/parts` with the series' whole new order (`lib/adminSeries.ts`, `placeBefore`/`shift`, tested), which also takes the post out of the series it left, so no move needs two writes. "Edit" opens the record's own fields: name, description, status, planned parts, the completion sentence and up to six outcome cards with their box-and-arrow diagrams, previewed with the series page's own `SeriesOutcomes`. An update replaces every field, so `SeriesFields` carries them all. The rail and the header tab count series, not posts. The same change gives `GET /admin/docs/views` a per-document `read_to_end` (share of depth-measured views that reached the end, `DepthCounts::read_to_end`, `None` before any view reports depth) for the board's Read to end column, and `GET /admin/newsletter/stats` returns confirmed, pending and the last issue (`last_newsletter_issue`, shared with Analytics) for the Library's Newsletter panel. No migration. |
| 071 | 2026-11-02 | **Chrome font and code font are two tokens; only the code font is a setting** | ✅ | anneal and the boards use JetBrains Mono for labels (`--mono`) and Fira Code for programming text (`--code`). The site had one font setting driving both, defaulting to Lilex. `--mono` is now fixed in `_tokens.scss` and always loaded by `googleFontsQuery`; `--mono-code` follows the owner's code font (default `fira-code`, backend and frontend). The Default and Ayu theme families, the old `dark`/`light` palette and `--teal` are removed: the Themes board has seven families, and a stored retired family reads as `genuine` (`SiteTheme::without_retired_families`) without rewriting the stored value. `frontend/parity` compares every board with its route (computed styles, keyframes, status) and `parity/legacy.mjs` fails on old-design code; both are ratchets, so deviations may shrink but not grow. Inter loads 400-800 so the boards' headline weights are real. A code font already saved in Settings still wins until the owner changes it. |
| 078 | 2026-11-02 | **Search fields suggest in the browser through one `Typeahead`; no separate suggest endpoint** | ✅ | Every search/filter input is `components/ui/Typeahead.tsx` (ARIA combobox over the shared `.k-menu` popover). Suggestions are ranked by the ⌘K `TypeaheadIndex` (prefix, typo, word order) over lists each page already holds, or by an optional debounced, abortable `fetchSuggestions` for a remote source. A server suggest endpoint was not added: the browser already downloads the published index (`/api/search/index`, revalidated with a 304), ranking 2,000 entries takes well under a millisecond, and a second engine would add a round trip and a second ranking to keep in step. `typeaheadCoverage.test.ts` fails for a raw search-looking `<input>` outside its `EXEMPT` list. |
| 069 | 2026-11-02 | **Import parses in the domain, fetches in infra and saves through `SaveDocument`; files are read in the browser** | ✅ | The AuthorTools board's Import starts a draft from a GitHub gist, a Jupyter or evcxr notebook, or a Markdown file. Each source is a pure parser in `domain::import` (`from_gist`, `from_notebook`, `from_markdown`, plus `gist_id`, which refuses anything but a hex id before a request is made) producing one `ImportedDraft`: Markdown files become prose, other gist files fenced blocks named after the file; notebook cells become prose or code in the kernel's language, text outputs `text` blocks and PNG outputs figures; frontmatter (`title`, `summary`/`description`, `topic`, `tags`) fills the document panel and GitHub alerts become `:::callout` blocks. `app::ImportDraft` stores each figure through the `StorageBackend` port, records it in the media library, points the body at it, picks a free slug (`free_slug`, now shared with `DuplicateDocument`) and saves a draft post through `SaveDocument`, so an import renders, indexes links and snapshots a revision exactly like an editor save. `POST /api/admin/import` takes `{kind: "gist", url}` or `{kind: "notebook" \| "markdown", name, content}`: the browser reads the file and sends text, so no multipart upload is kept that the server would only parse and discard. The route allows 16 MB because a notebook carries its figures as base64; each figure is still capped at 5 MB like a hand upload. Gists are fetched unauthenticated from the GitHub API (60 an hour is plenty for one author); a file GitHub truncated (over 1 MB) is refused. No schema change. |
| 068 | 2026-11-02 | **"What changed" notes are the author's own lines in their own table, not derived from revisions** | ✅ | The ReaderPlus board shows readers "Updated since you read it", a dated list of changes and an "● updated" badge. Revisions can't supply the wording: autosave fills them, pruning trims them, and `domain::history` can only say "+12 words". So migration 0037 adds `document_changes` (document, day, one line), written from the editor's History panel on a live document (`POST /api/admin/docs/{slug}/changes`) and returned with the page (`changes`) and, as the newest note's time, on each post card (`changed`). `domain::ChangeNote` folds whitespace to one line and caps it at 280 characters. A note carries `code`, ~~removed~~ and ++added++ marks, parsed by `lib/changes.ts` (pure, tested). Whether a page is "updated" for a reader is decided in their browser from the read history they already keep (they read some of it, and the newest note is later than their last progress and last look), so the server learns nothing about who read what. |
| 067 | 2026-11-02 | **Demo activity is seeded in production too, once per block, with demo rows tagged `is_demo`** | ✅ | The owner wants the live site to look like the boards before it has readers, and keeps the dev seed in prod for now. Content alone (ADR-065) left every activity screen empty: Analytics, Home counters, Calendar best slots, Library figures, Notifications, Author tools, Discover's "Others asked". `infra::seed_demo` adds those on every start in every build: the fabricated analytics (formerly dev-only), a draft and a scheduled post (`metadata.notify = false`, so the scheduler never emails anyone), a review link with comments, post comments, likes, editor revisions, Discover questions and the board's notifications. Each block is recorded in `seeded_items` under `demo:<block>` and runs once ever, so a restart adds nothing and a deletion sticks. Tables real readers also fill gain `is_demo` (migration 0036) so a later switch or report can leave demo rows out without deleting them. Subscribers and AI spend are deliberately not faked: a fake subscriber would be emailed on publish, and fake spend would count against the monthly AI cap. Seed posts already in the database that predate card glyphs get the seed's `metadata.glyph` once, only where the key is missing (`glyph:<slug>` in the ledger). Supersedes the "fabricated analytics stay dev-only" part of ADR-065. |
| 066 | 2026-11-02 | **A series' completion sentence is a column the author writes, not built from its outcomes** | ✅ | The ReaderPlus board's completion card reads "48 minutes across three parts. You can now build a queue, reclaim its memory, and pick the weakest correct ordering." The length is counted from the parts, but the outcome cards' labels are noun phrases ("Queue", "Reclaim") that can't be joined into that sentence without guessing grammar, so migration 0035 adds `series.completion` (text, default empty, ≤ 280 characters, `Series::with_completion`). Empty leaves the sentence out. Whether a reader finished is their own read history, so nothing about the card is stored per reader. Parts now carry their tags in the series API for the card's chips. |
| 065 | 2026-11-02 | **The backend seeds demo content in production too, and never brings back what the owner deleted** | ✅ | The owner keeps the demo seed on the live site for now, but release builds skipped seeding, so seed posts, series and pages added since the site was first filled never reached production. `server::seed_content` now runs `seed_if_empty` and `seed_missing` on every start in every build; fabricated analytics stay dev-only. Skipping existing slugs already protected the owner's edits. Deletions needed more: a re-seed on every start would put back a seed post or series the owner removed. Migration 0034 adds `seeded_items`, a ledger keyed `document:<slug>` / `series:<slug>`: an item is recorded when inserted or first found present, and `seed_missing` skips anything recorded. The whole-corpus link pass runs only when a start actually added documents, so a normal start never re-renders the owner's pages. Supersedes the "dev-only" half of the seed's original design. |
| 064 | 2026-11-01 | **The editor is one workspace over one session hook; "Email subscribers" is per-document metadata (`metadata.notify`), on unless set false** | ✅ | The Editor and EditorParts boards replace the split editor (`EditorForm.tsx` and its 22 parts are deleted). `components/editor/useEditorSession.ts` owns the TipTap editor, the fields, the layout reducer and the save reducer (`lib/editor/saveState.ts`); the canvas, Markdown view, panels and dialogs read it and never hold copies. The Publish dialog's "Email subscribers" switch needs one bit per document, so it rides in the metadata JSON rather than a column (no migration); the save handler, Library status change and scheduler skip the newsletter when it is false. |
| 063 | 2026-11-01 | **A reader's theme is a family and a mode, stored apart; motion is the reader's too** | ✅ | The Themes board's popover has Mode (System, Dark, Light) beside the family cards. With one stored variant (`themeSession`) "Nord, following my system" can't be expressed: picking a family had to fix a mode. So the session keeps `themeFamilySession` and `themeModeSession` separately; `resolveTheme` is family = reader's else owner's, light = reader's mode else the system's, and the boot script mirrors it and re-applies on an OS change while no mode is set. Motion (animated accent words, reduce motion) lives in `localStorage` under `motionPrefs`: accent words falls back to the owner's `accent_words`, reduce motion sets `html[data-motion="reduce"]`. Both are applied by the boot script before first paint. The unused time-of-day mode is removed rather than kept beside System. Supersedes the reader half of ADR-056. |
| 062 | 2026-11-01 | **A post's share image is generated from one drawing used twice; its settings live in `metadata.social`** | ✅ | The AuthorTools board's Social card previews the 1200×630 share image with a Title / Diagram / Quote layout and a title override. `components/social/SocialCardArt` draws it with flex layout and inline styles only, so the same component renders to PNG in `app/social/[slug]` (`next/og`, Satori, with Inter and JetBrains Mono shipped under `frontend/assets/og` and traced into the standalone build) and is shown scaled in the Author tools preview: the preview cannot drift from the image. The card is drawn in the genuine dark palette with fixed hex colours, since an image has no theme. Settings are a `domain::SocialCard` (layout enum, title ≤ 120, quote ≤ 280, Quote needs a line) under `metadata.social`, written by `PUT /api/admin/docs/{slug}/social` (`app::SetSocialCard`, like `ChangeLifecycle` it changes one field of the stored document), not a column: it is presentation of one document, read with it. The post page's `og:image` is the owner's SEO image if set, otherwise `/social/{slug}?v=<hash of what the card draws>`, served with an immutable cache header, so any change is a new URL and old shares keep their picture. `og:title` uses the override. A Diagram card without a cover, or a Quote card without a line, draws the Title layout. |
| 061 | 2026-11-01 | **"Others asked": questions counted per visitor-day, reported by the browser, shown from two askers** | ✅ | Discover's right panel lists what other readers asked near this search. One additive table, `discover_question_asks` (migration 0033), one row per question key, visitor and day; the key is `domain::search::question_key` (lowercased words, punctuation dropped, order kept, since "paxos vs raft" can be a different question). The count is distinct visitor-days, using the daily-rotating hash `page_views` already uses, so no IP or user agent is stored and a reload or a reader asking twice in a day counts once. The search itself stays a pure GET: Next renders Discover server-side, so the backend would see the frontend server rather than the reader, and a reload would count again. Instead the browser sends `POST /api/discover/questions {question, nearest}` once per tab session after the results show (rate-limited, best-effort, 204). "Near" means the same nearest page: a page lists questions whose top result was that page, and a question lists the others that landed on its own top result. The slug must be a published page, so the list can't be pointed elsewhere. A question is shown only once two visitor-days asked it, so a one-off question (which may be personal) is never published. Reading the panel never fails the search: an error is logged and the panel is left out. |
| 060 | 2026-11-01 | **Content health is computed from the published corpus at read time; only the outside world's answers are cached** | ✅ | The AuthorTools board's content-health card reports dead external links, code blocks pinning an old crate, orphan posts and old posts still read. Orphans (no published page links in) and stale-but-read posts (untouched 18 months, viewed in the last 30 days) are plain queries over `document_links`, `documents` and `page_views`. Links and crate versions need the network, so a background task (`infra::health::spawn_health_checks`, a minute after start and every six hours) checks each external URL in published HTML weekly and each pinned crate on crates.io daily, four requests at a time, and migration 0032 caches the answers in `link_checks` and `crate_versions`, keyed by URL and crate name. Which posts contain them is read from the documents when the report is built, so an edit never leaves a stale mapping behind and no per-document table has to be kept in step. The rules are pure domain code: `pinned_crates` reads `[dependencies]` tables in a `toml`/`Cargo.toml` block line by line, `is_outdated` compares compatible release lines (major.minor, or 0.minor), and `LinkHealth` counts only 404/410 as broken, since a timeout or 5xx is often the other site's bad hour. The orphan "✦ suggest" lists posts sharing a tag, not an AI call. |
| 059 | 2026-11-01 | **The admin editor's Markdown codec runs in Rust, as WASM: a direct writer, a compact save stream, no syntect in the module** | ✅ | One parser for the site and the editor (IMPLEMENTATION.md §rendering). The first build used comrak's formatter and serde JSON from `getJSON()`, and saving was slower than tiptap-markdown. A direct writer (CommonMark flanking rules, comrak's `~` look-through, marks Markdown can't express dropped rather than written as stray delimiters; property-tested) plus a control-character stream written straight from the ProseMirror tree make save 1.3–7× and open about 5× faster than the JS path at every measured length (`frontend/bench/editorCodec.mjs`). The ABI is raw `alloc` + `(ptr, len, capacity)` exports, not `wasm-bindgen`: four functions don't need the glue. **Deviation from IMPLEMENTATION.md:** the editor keeps lowlight for code blocks; syntect in WASM was about 20× slower per keystroke, so the module ships without it (2.9 MB → 686 KB). |
| 058 | 2026-11-01 | **Draft review links are their own records, open to anyone with the token for a fixed time; the writing goal is a setting and its record is derived** | ✅ | The AuthorTools board sends a draft to reviewers without accounts. Migration 0031 adds `review_links` (random v4 token, `can_comment`, `expires_at`, `revoked_at`) and `review_comments` (quoted `anchor`, name, body, `from_owner`, `resolved_at`), both cascading from the document. `domain::ReviewLinkState::at(now, expires_at, revoked_at)` decides open / expired / revoked in one place, and `ReviewComment::new` checks the name, body and passage lengths for reviewers and owner alike. `GET /api/review/{token}` returns the rendered draft only while open; a closed or read-only link refuses comments as if the token were unknown, so probing tells nothing. Comments go through the same IP rate limit and honeypot as post comments and ring the owner's bell (`review_comment`, linking to `/admin/tools?doc=`). Comments on a review are kept apart from public `comments` because they belong to a link, not a published page, and must disappear with the draft. The writing goal is `site_settings.writing_goal`; published days come from `documents.published_at`, drafted weeks from draft `document_revisions`, words from published bodies, and the next slot from the Calendar's best slots, so nothing new is stored. Week marks, the month count and the streak are pure domain functions (`domain::goals`). |
| 057 | 2026-11-01 | **The newsletter sends designed HTML with a text part, one-click unsubscribe, and per-topic subscriptions** | ✅ | The Email board draws the new-post and confirm emails. They are rendered by pure functions in `infra::email_templates` (table layout, inline styles, because mail clients drop most CSS): light by default with a `prefers-color-scheme: dark` override for clients that honour it, while the Settings preview renders either scheme outright so it doesn't depend on the admin's browser. Every email is `multipart/alternative` with a plain-text part. The `Mailer` port now takes an `Email` value instead of `(to, subject, body)`. New-post emails carry `List-Unsubscribe` pointing at `POST /api/newsletter/unsubscribe/{token}` with `List-Unsubscribe-Post` (RFC 8058), since a mail client's button has no page to click through. What the email says about a post (topic, reading time, series part, other recent posts) is captured when it is published and stored in each outbox row, so a retried delivery sends the same email; rows queued before this carry only title and slug and still render. "<Topic> posts only" narrows a subscription (`subscribers.topics`, migration 0026, additive; null keeps every existing subscriber on every post), through a frontend page that calls `POST /api/newsletter/topics/{token}/{topic}`, same pattern as ADR-046. A post with no topic still goes to everyone. The topic narrows only a subscription to every post: `recipients_for(slug, topic)` still adds the post's series followers (ADR-053). The board's Digest tab is not built: there is no digest send. |
| 056 | 2026-11-01 | **Settings is one page with a rail; the theme is a default family plus the families readers may pick; page widths and AI spend are site settings** | ✅ | The Settings and SettingsMore boards replace the old settings index and its Theme and Layout pages. **Theme:** the owner asked to drop what the boards don't draw, so per-page overrides, custom themes, theme import/export and the site accent picker are deleted front and back (supersedes ADR-018 and the theme half of ADR-016). `SiteTheme` is now `{theme, reader_families, accent_words}`; stored blobs from before still parse, their extra fields ignored. Readers keep their own family and accent choices. **Layout:** reading column, index pages, both rail widths and which rails a post shows are `site_layout` in `site_settings` (`domain::SiteLayout`, validated ranges), applied as CSS variables by the boot script before first paint (supersedes ADR-036's per-browser localStorage widths, which only the owner's own browser ever saw). **AI:** each feature can be switched off, spend has a monthly cap, and every call is logged with its tokens and cost (`ai_calls`, migration 0024; cost comes from rig's reported usage, so it is null for providers that don't price). `infra::ai_usage::admit` refuses a feature that is off or over the cap with 403 `AiPaused` before any provider is called; search's meaning tier just drops out. Reindexing is a background job with progress, pause and "changed only" (documents whose embeddings are older than their last edit or from another model). **Topics:** Settings → Topics edits the topic record (ADR-050), start-here posts included. A topic keeps one fixed colour across every theme, so the colour is checked (WCAG, 3:1, `lib/contrast.ts`) against every theme readers can pick, and a passing shade of the same hue is suggested; 4.5:1 is impossible for one colour on both dark and light grounds. |
| 055 | 2026-11-01 | **A series part has an optional short label, stored beside its position** (migration 0030) | ✅ | The Main board's series cards caption the parts by name ("queue → reclaim → ordering → (soon) stack"). A post's title is far too long for that and no record held a short name, so `documents.series_label` holds one, next to `series_part`, because it names the post's place in that series and goes when the post leaves it (`check`: only set while `series_id` is, never blank). It is optional: the card shows "part N" for a part without one. It travels in `SeriesPlacement` (every document DTO and the save request) and in each `/api/series` part. The same migration backfills the labels and the code glyphs (`metadata.glyph`) of the seeded posts, once, filling only empty values: production still runs the dev seed, and a backfill on every start would bring back a label or glyph the owner had cleared. |
| 054 | 2026-11-01 | **Analytics as two fixed views (Readers, Server) on an `AnalyticsRepository` port; the beacon reports a view twice; no Docker socket** | ✅ | The Analytics board replaces the movable `AnalyticsDashboard` grid with two pages, `/admin/analytics` (Readers) and `/admin/analytics/server`, whose widgets sit where the board puts them; the board's own note asks for fixed widgets, so `react-grid-layout` and the saved layouts are gone rather than replaced by a drag hook. All analytics SQL moved out of `infra::repo` into `infra::analytics_repo` behind the `AnalyticsRepository` port (one impl now; the counting rules live in `domain::analytics`: `ReadDepth`, ranges, buckets, the best reading slot). Read depth and "reading now" need to know when a view starts and how far it got, so the beacon sends `open` (a client-made `view_id`, path, referrer) and `close` (same `view_id`, `read_ms`, depth rounded to a quarter); migration 0021 adds `page_views.view_id` (unique where set) and `depth` (checked to 0/25/50/75/100). A view that is open with no close is "reading now" for 30 minutes. Host figures come from the existing `sysinfo` collector, now sampled into a day of per-minute history; the board's container list is replaced by the API's own process (CPU, memory, threads, open files, uptime from `/proc/self`). Listing containers would need the Docker socket mounted into the API, which gives it root-equivalent access to the host; the owner keeps it off, so the view shows only what the app can read about itself. "Ask your analytics" (`POST /api/admin/analytics/ask`) sends the same Readers payload the page shows as context to the configured AI provider, so its answers can only cite figures the owner can see. |
| 053 | 2026-11-01 | **Following one series; outcome cards on the series record** | ✅ | The Series board has "Follow series" and a planned part's "Notify me", so a reader can ask for one series' new parts without taking every post. Migration 0022 adds `subscriber_series` and `subscribers.all_posts` (default true, so everyone already subscribed keeps every post); `POST /api/newsletter/follow {email, series}` goes through the same double opt-in, rate limit and honeypot as subscribing (shared `screen_signup`), a confirmed address follows at once, and subscribing later only widens `all_posts`. Publishing announces a post to `SubscriberRepository::recipients_for(slug)`: confirmed subscribers to every post plus confirmed followers of the post's series, which replaces `list_confirmed`. Unsubscribing deletes the row and its follows cascade. The board's "What you'll be able to do" cards are data the owner writes, so migration 0023 adds `series.outcomes` (jsonb array) holding `domain::SeriesOutcome { label, part, text, diagram }`; it deserialises only through `SeriesOutcome::new` (`serde(try_from)`), so stored rows and API input pass the same checks, and box tones and arrows are enums matching the board's `.bx` variants. A sibling table rather than Settings' planned per-topic column: a series is a record with an id, a topic is a key. |
| 052 | 2026-11-01 | **Projects leave the CMS** | ✅ | The owner's projects live on the static site (genuinebasil.dev), so the CMS's project kind had no page to render on. Rather than keep a kind with nowhere public to go, `Kind::Project` is removed end to end (API, graph, Discover, search, admin, editor, seed) along with the directives that existed only for case studies (`hero`, `rainbow`, `comm-table`, `signal-list`, `footer-links`, `featured-projects`, `portfolio-projects`). Migration 0027 deletes any project rows; production had none. The About page goes with it. Supersedes the project parts of ADR-007/014. |
| 051 | 2026-11-01 | **The document lifecycle is a domain state machine with its own columns; the Library and Calendar change it through one endpoint** | ✅ | Scheduling used to hide in `metadata.scheduled_for` beside a two-valued `status`, so "scheduled" was a convention the scheduler, the editor and the admin list each re-derived. `domain::Lifecycle::{Draft, Scheduled { at }, Published { at }}` makes it one value with tested transitions (`transition`, `publish_if_due`, `went_live_from`), and migration 0019 stores it as `status` + `scheduled_at` + `published_at` with check constraints, so a row can't be scheduled without a time or published without a date. The scheduler's update is guarded by `scheduled_at = $2`, so a post rescheduled while the tick runs is not published at the old time. `PUT /api/admin/docs/{slug}/lifecycle` (`app::ChangeLifecycle`) lets the Library's bulk bar, kanban drops and the Calendar's drags change state without sending the whole document back; it returns whether the document went live, which is now the only trigger for the newsletter (a re-save of a published post used to send it again). Per-document views come from `page_views` by public path (`domain::public_path`), so no new table. Best publishing slots are computed in the domain (`publishing::best_slots`) from a UTC weekday/hour histogram and shown in the browser's local time; below 200 views there is no signal and the endpoint returns none. |
| 050 | 2026-11-01 | **Series and topics are records, not metadata or a settings blob** (migration 0018) | ✅ | The redesign's Series and Topic pages need things a post's `metadata.series {name, part}` and the `site_settings.topic_colors` overrides couldn't hold: a series description, status and planned parts, and a series with no published parts yet; a topic label, description and cover motif. `series` is a table; `documents.series_id`/`series_part` place a part, with `unique (series_id, series_part) deferrable` and renumbering on every write so parts stay gapless (saving at part *n* inserts there). `PUT /admin/series/{slug}/parts` sets a whole series' membership in one write, which replaced the old name-keyed reorder and the two-call cross-series move. `topics` replaces the hardcoded seven colours that lived in three hand-synced copies (`TOPIC_COLORS`, `$topics`, `.t-*`): the layout now emits `--t-<key>` variables and `[data-topic]` scopes from the record, so server and client components colour topics identically on first paint. Supersedes the `series`-in-metadata half of ADR-014. |
| 049 | 2026-11-01 | **CI refuses unannotated destructive migrations** | ✅ | The pipeline is anneal's (ADR-041); this adds anneal's migration guard. Postgres is the only source of truth and the backend migrates on start, so a destructive migration reaches production with no further prompt. `scripts/check-migrations.py` diffs `backend/migrations` against the PR base or the previous master commit: edits, renames and deletions of applied migrations fail (sqlx checksums them), and a new migration with DROP TABLE/COLUMN, TRUNCATE, DELETE FROM, ALTER COLUMN TYPE or an UPDATE without WHERE fails unless it carries `-- allow-data-loss: <why>`. A comment, not a separate allowlist, keeps the reason next to the SQL it excuses. A regex over the SQL can be fooled, which is fine: it is an early warning, and every deploy still takes a backup first. |
| 048 | 2026-11-01 | **Discover by meaning: questions, passages, a PCA map and "surprise me", all from the stored chunks** | ✅ | The Discover board asks four things of the same vectors, and none of them needed a schema change, because `document_embeddings` already stores every chunk's text and position. **Passages:** a result is collapsed from its nearest chunk (ADR-033), so that chunk is returned as the passage, numbered by position, and the card links into the page with a URL text fragment rather than a stored anchor. **Questions:** a typed question is embedded with the same provider and searched exactly like a page centroid (same HNSW-vs-exact recall check); `ts_headline` marks the question's words inside each passage, labelled as wording overlap, not as the reason it matched. With no provider the question falls back to full text over the weighted index ⌘K uses (any word, `ts_rank_cd`), and the panel says so. **Map:** `domain::project_to_plane` is a PCA over page centroids (Gram matrix + power iteration, pure and tested), linear on purpose so distance on the map means distance in embedding space; t-SNE/UMAP would read better and invent clusters a sixty-page corpus doesn't have. Computed per request (pages × pages is tiny), so no projection is stored to go stale. **Surprise:** "far but related" is a page in another topic just past the nearest five, joined to the source by the existing weighted shortest path (`infra::connect`); "different topic, same idea" is the nearest page sharing neither topic nor tags, shown with the closest pair of chunks across the two pages. |
| 047 | 2026-11-01 | **403, 410 and 429 are real responses with real producers** | ✅ | **403:** `GET /api/{posts,projects,pages,wiki}/{slug}` answers 403 when the slug is a draft (404 only when nothing lives there), so a reader holding a draft's link is told to ask for a preview link. `getDoc` calls Next's `forbidden()` (`experimental.authInterrupts`), which renders `app/forbidden.tsx` with a real 403. **410:** a document with `metadata.retired = { on: "YYYY-MM-DD", note?, see?: { label, href } }` (`domain::Retirement`; an invalid date is ignored so a half-written block can't take a page offline, and `see` must be a path on this site) answers 410 `{title, retired_on, note, see}`. A page component can't set a status in Next, so `proxy.ts` asks `GET /api/retired` (kept for a minute) and rewrites those addresses to `/gone` with status 410; `/gone` reads which address from a request header and looks it up again, so it cannot be made to say anything the API didn't. **429:** `RateLimiter::check` replaces `allow` and returns the wait, so every limited endpoint (comments, reactions, subscribe, AI, search) answers 429 with `Retry-After` and `retry_after_secs`, not just login. Subscribing while limited goes to `/slow-down?retry=N`, which counts down. `ApiError::into_response` is one match: the old early-return plus a second match with unreachable arms is gone. |
| 046 | 2026-11-01 | **Newsletter links are frontend pages; the API is JSON-only; unsubscribing deletes** | ✅ | The Errors/States boards give "check your inbox", "you're subscribed", "you're off the list" and "link expired" their own screens, so `/newsletter/check`, `/newsletter/confirm/[token]` and `/newsletter/unsubscribe/[token]` are Next routes and Caddy no longer sends `/newsletter/*` to the backend. `POST /api/newsletter/confirm/{token}` answers `confirmed`, `expired {email}` or `unknown`; `POST .../unsubscribe/{token}` answers 204 or 404; `subscribe` answers `check_email` or `already_subscribed`. A link lives 24 hours (migration 0020, `token_expires_at`); subscribing again while pending issues a fresh token, which is the resend path, so no separate resend endpoint exists. Unsubscribing deletes the row, as the board promises ("your address is deleted"), so `status` is now `pending | confirmed`. The pages call the API when they open, not during server render, so a mail scanner that only fetches HTML confirms and removes nobody. `GET /api/suggest?path=` powers the 404's "did you mean": `pg_trgm` similarity of the last path segment against titles and slugs (floor 0.25, three results). |
| 045 | 2026-11-01 | **Search: four tiers fused in the browser; the render also produces what search indexes** | ✅ | The Search board needs titles and tags to match as you type, whole-page full text, code, and meaning. Titles and tags run client-side over a trigram inverted index (`lib/search/typeahead.ts`), served whole from `GET /api/search/index` with an ETag: it is a few hundred entries, so a round trip per keystroke would be slower than the work. Full text, code and meaning are server tiers behind one `GET /api/search`, debounced, and the palette merges all four with reciprocal rank fusion, keeping the strongest reason per document. What search indexes is produced by the same render that produces `body_html` (`Rendered.search_text`, `Rendered.code_blocks`), because directives are prose that only exists once rendered, and a second parser of the markdown would be a second thing to keep right. `search_text` is stored next to `body_html` and is not derived in SQL. Code blocks go to `document_code_blocks` (rewritten per save like `document_links`), behind `DocumentIndexRepository`, which supersedes `DocumentLinkRepository`. Because stored output now depends on the renderer, `RENDERER_VERSION` (in `infra/render.rs`) is recorded in `site_settings` and startup re-renders the corpus once when it changes (`infra/rerender.rs`, in the background, without touching `updated_at`). Typed text becomes `to_tsquery` prefix terms built from letters and digits only (`domain::search::prefix_tsquery`, property-tested), so typed text cannot inject query syntax. Meaning needs an embedding provider, costs money per query, and so is rate-limited and optional (`meaning: null`). Replaces the original `plainto_tsquery` over title and summary (migration 0001) and the markdown-stripping excerpt cleaner. |
| 044 | 2026-11-01 | **Passphrase-only sign-in with a server-side lock policy; a public `/api/status`** | ✅ | The Login board asks for one passphrase. The site has exactly one account (seeded from `ADMIN_USERNAME`/`ADMIN_PASSWORD`), so a username added nothing but a second thing to type. `POST /api/auth/login` now takes `{passphrase}` and verifies it against the owner's hash; with no owner, it verifies a dummy hash so the timing matches. The board shows attempts left and a 15-minute lock, so the policy has to be the server's: a client-side count resets on reload. It is a pure state machine in `domain::login_policy` (`LoginAttempts`, `LoginGate::{Open, Locked}`, time passed in), kept per client in memory by `infra::login_guard`. In memory is right for one instance: a restart forgets failures, which favours the owner and gives an attacker nothing, since they can't restart the server. Refusals carry what the form needs: 401 `{attempts_left}`, or 429 `{retry_after_secs}` with `Retry-After`. This supersedes ADR-029's per-minute `RateLimiter` on login only; the other public writes keep it. `GET /api/status` gives the sign-in page live, non-sensitive figures: db latency, readers today and a week ago, subscribers, and the build (`BUILD_SHA`, which CI bakes into the image). It deliberately leaves out drafts and the publishing queue, which the board shows: nothing unpublished is visible before sign-in. |
| 043 | 2026-11-01 | **The redesign header: server-owned navigation, browser-owned reading history, named accents resolved per mode** | ✅ | The two-tier header (Header board) replaces `Nav.tsx`. Its areas and widgets are a site setting (`navigation` in `site_settings`, `GET /api/navigation`, `PUT /api/admin/navigation`, validated by `NavigationSettings`) instead of per-browser localStorage, so every reader sees what the owner set. The progress rings combine `GET /api/nav` (published slugs per area in reading order, `domain::NavSummary`) with a read history kept only in the reader's browser (`lib/readHistory.ts`): the server never learns what anyone read. Series membership has one reader, `domain::SeriesPlacement`, now shared by the graph, retrieval and the header. Reader accents are names (`html[data-accent]`) with a dark and a light value in CSS, because one inline hex cannot read well in both modes; owner hex accents stay inline. The old navbar's layout knobs (density, corner, link style, hide-on-scroll, widget sides), its status-line widget and the page-layout nav width are removed rather than kept beside the new header. |
| 042 | 2026-11-01 | **Latest dependencies everywhere; rig 0.46 with our own vector query; one test container; TypeScript 7 side by side with the TS 6 API** | ✅ | All Rust and JS packages are on their latest majors. rig 0.46 split the agent runtime into `rig-agent`, so `infra::ai` builds one provider-erased `DynModel<Completion>` and a single agent path, instead of one builder per provider. Similarity search no longer goes through `rig-postgres`: `embeddings_repo::nearest_chunks` is one sqlx query that joins `documents`, so migration 0016 drops the denormalised `document` JSONB copy. It also removes the leading-space workaround for rig-postgres's `WHERE` bug (supersedes ADR-027). sysinfo 0.40 makes host reads fallible: the collector can fail to start (logged; the System tab reports no data), and load average and uptime are optional rather than zero. Integration tests share one Postgres container and clone a migrated template database per test (2.5 s instead of ~9 s). Property tests (proptest) cover the directive scanner, the argument grammar, slugs and chunking. They found that a quote inside a word (`info"Heads up"`) was silently accepted; it is now a diagnostic. divan benchmarks cover the save path (`cargo bench --bench content_pipeline`). typescript-eslint and Next import the TS 6 API (`typescript` → `@typescript/typescript6`); `tsc` is TS 7 (`@typescript/native`) and is the single type check (`next build` skips its own). |
| 041 | 2026-11-01 | **One CI/CD workflow: tested images by commit sha, deployed over a forced-command SSH key** | ✅ | Replaces the split `ci.yml` + `deploy.yml`. The old split pushed images even when CI failed, and its deploy step was commented out. Now `images` builds `:<sha>` in parallel with the checks, and `deploy` (needs all jobs) retags `:latest` and runs `deploy/deploy.sh <sha>`; the CI key can run nothing else. `deploy.sh` is the only deploy path, by hand too (`just prod-deploy`; the box no longer builds images). It takes a backup first and waits on container healthchecks. The backend gets a std-only `healthcheck` binary, because its image is distroless. It recreates the gateway Caddy only when the Caddyfile changed: a single-file bind mount keeps the old inode after `git reset`. Automatic rollback runs only when the release added no migration, because sqlx refuses a database with an unknown migration. The frontend Dockerfile now requires `NEXT_PUBLIC_SITE_URL`; the old silent default baked in the wrong domain. Build speed: cargo-chef caches dependencies as a layer (before, each image build recompiled everything in 524 s), and the release profile is thin LTO with default codegen units (code-only rebuild 25 s vs 88 s locally, binary 33 vs 24 MB). Same shape as anneal (learn-rust). |
| 040 | 2026-08-10 | **Semantic six degrees — weighted Dijkstra over authored links plus similarity edges, as a trace mode on `/graph`** | ✅ | Phase 16.3. *"How are these two pages connected?"*, answered even when no chain of links exists. **Dijkstra, not BFS**, because the edges are not equal: an authored `[[wikilink]]` is a connection someone made on purpose, a semantic edge is an observation that two pages use similar language, and treating both as one hop lets a chain of vague resemblances beat a chain of real links. An authored edge costs 1000, a shared-tag edge 2000 (real signal, nobody chose it), and a semantic edge `1000 + distance × 4000` — always dearer than a link, so a written route wins whenever one exists, while a near-identical pair can still beat two hops. Costs are integers in thousandths because `f64` is not `Ord` and a total order is the one thing the priority queue requires. Similarity edges are a **k-NN graph at k=6**: `k` decides whether the augmented graph stays a graph at all — too high and everything is two hops from everything, which is the failure mode of unweighted threshold edges. Centroids load in **one query** and the k-NN runs in-process: forty-odd pgvector queries to build one graph would cost more than the arithmetic at this corpus size (revisit above a few thousand pages). Degrades rather than fails — with nothing embedded the search still runs over authored links alone, and the readout says so. **UI follows `marginal/docs/ui-mockups/graph-algorithms.html`**: the algorithm names itself, the answer is one inline chain, and a cost line reports the hop mix. Endpoints are picked **by clicking nodes on the canvas**, not from dropdowns — direct manipulation on a graph beats scanning a 47-item select. Placement is load-bearing: the left column, the bottom row and the top-right corner are already claimed by the filter, the stats and the node-detail panel, so the readout sits in the gap all three leave. `?from=&to=` traces on load, making a route a shareable link. |
| 039 | 2026-08-10 | **Reading paths — greedy set cover for *which* pages, topological sort for *what order*, as a second mode on `/discover`** | ✅ | Phase 16.4/16.5. Two algorithms answering two questions, kept separate because a set that covers a topic is not automatically a sequence you can read. **No new route**: `/discover` is already a three-pane shell (picker · results · a panel explaining the method) and already the "how do these relate" surface, so the reader asking *"what should I read before this?"* is in the right place instead of needing to know a second page exists. Three decisions the implementation forced, each one a correctness fix rather than a preference. **(1) Tag edges are excluded entirely.** With them in, the path to a parser post proposed *Raft leader election*, because both are tagged `rust` — a true statement about tags and useless advice. Shared tags mean two pages are *about* similar things, which is Discover's question, not this one. **(2) Sequence edges are followed backwards only.** Part 4 is not preparation for part 3; the graph stores edges by unordered pair, so reading them both ways put later parts in the prerequisites. **(3) The two sequence kinds store direction in *opposite* conventions** — `add_series_edges` runs earlier→later, `add_wiki_edges` runs child→parent — so reading `from`/`to` directly orders series correctly and wiki backwards. A `sequence()` helper normalises both to `(before, after)`, and it is the only place either convention is known. Set cover then runs in two phases: cover first, then fill the remaining budget by rank — a pure minimum cover picks part 2 alone for a three-part series (part 2 touches 1 and 3, so it *covers* them), which is a correct cover and a useless reading list. Every step reports whether the author ordered it or PageRank did, and the panel reports the mix, because "more central, therefore more foundational" is a guess a summary page breaks. |
| 038 | 2026-08-10 | **`:::icon-cards` for the about page's card blocks, and the admin top reorganised around one action** | ✅ | The about page's "Currently" card and its "Focus areas" list are the same anatomy — icon, title, description — differing only in emphasis, so they are one directive rather than two: `:::icon-cards` renders a stack, and `:::icon-cards accent` tints the icon wells with the page accent, which is the whole visual difference between the single highlighted card and the run of equal-weight ones. Icons come from the same fixed vocabulary `:::timeline` uses (ADR-037), extended with `chip`, `network` and `clock`, so one name means one glyph across every directive; an unknown name is reported *and the card still renders*, because a typo in the icon field shouldn't delete the paragraph next to it. On the admin content page the toolbar had grown to a search box plus five buttons, which put "where you can go" and "what you can do here" in the same row at the same weight. Search moves to its own full-width row (the same act it leads with on the public indexes), Series/Comments/Settings become navigation chips beneath it, and the toolbar keeps only `+ New` (the one thing that creates something, now the single filled control) and Log out. Unlike the public indexes, the admin stat cards **stay**: there they were a filter whose name wasn't on the control, but here they *are* the filter — published/drafts/scheduled is the axis an editor works along. |
| 037 | 2026-08-10 | **`:::timeline` gained a rich form (icons + a current entry), and saving a theme now ends any navbar preview** | ✅ | The about page's timeline is authored markdown, so the mockup's icon-per-entry, highlighted-latest treatment could not be reached without changing the directive. Rather than a second directive, `:::timeline` accepts a pipe form (`2026 \| genuine.dev \| Built this site. \| home \| current`) matching the convention `:::uses-section` and `:::now-status` already use, detected by the presence of a `\|` so a description containing an em dash can't be mistaken for the legacy `YEAR Title — desc` form — which still renders, so existing timelines needed no edit. Icons are a **fixed vocabulary** (`home`, `work`, `layers`, `book`, `shield`, `terminal`, `flag`, `star`), not author-supplied SVG: the entry is otherwise plain text, and accepting markup there would put raw HTML into the page from a field nobody would think of as HTML. An unknown icon reports a diagnostic naming the valid set *and still renders the entry* — a typo in one field shouldn't delete the row. The first entry is highlighted unless another is marked `current`, so an existing timeline gains the mockup's "latest is highlighted" behaviour with no edit at all. Note `body_html` is rendered at save time and cached, so a document written before this change keeps its old markup until re-saved. Separately, a real bug this surfaced: **saving in Settings → Theme applied to nothing visible** whenever the navbar picker had been used that session, because the resolution order is session variant > page override > site family and nothing cleared the session preview. Saving is the decision the preview stands in for, so `save()` now clears it. |
| 036 | 2026-08-10 | **Page width became an owner setting rather than a route list, plus the `marginal` theme family and mockup-matched header type** | ⛔ widths superseded by 056 | ADR-035's centring hard-coded which routes capped their width, which meant the judgement "this page is a reading surface" lived in `AppChrome` where the owner couldn't reach it. `lib/pageLayout.ts` turns that into a per-surface setting (full bleed / wide / narrow) with defaults that encode the same reasoning — reading surfaces (articles, series, projects, wiki) centre, composed or canvas surfaces (landing, about, graph, discover, admin) run full bleed. Stored in localStorage on the navbar-settings precedent, not the DB: it's an owner preference on their own browser, and the alternative — a migration, an API, and boot-script injection — buys SSR consistency for a setting only one person sets. The trade-off is real and accepted: a surface whose width the owner has *changed* from its default reflows once on first paint. The **editor is deliberately not configurable** — its file tree, document and inspector are one three-column instrument, and a max-width would break the layout rather than restyle it. `wide` is 1440px, not the mockups' 1120px, because at 1440 and up the mockup measure left a column's worth of dead margin beside the grid. The **`marginal` family** ports the mockups' own palette (near-black ground, violet accent) and takes its semantic hues from the mockups' topic colours, so a card tinted by topic there renders the same colour here; it ships dark-only, since inventing a light counterpart would be a different palette wearing this one's name. Finally the shared `PageHeader` lost its `accent` prop: the eyebrow is faint everywhere now, because a section's colour is already carried by `--section-acc` on its shell *and* by the active nav link, and tinting the eyebrow said it a third time. |
| 035 | 2026-08-10 | **Index pages reworked to the Marginal UI/UX pass: stat squares cut for a wide search, one card/row spec across every index, and search results paired with a live link-graph panel** | ✅ | Source mockups are checked in at `docs/mockups/marginal-uiux/` (unlike `ui-ux-mockup.html`, these are current and are the thing to check a change against). Three substantive calls. **(1) The stat squares are gone.** They showed a count you couldn't act on and applied a filter whose name wasn't on the control; the counts now ride on filter chips that say what they filter by, and the space goes to a full-width search field — the header's main act on a page whose job is finding something. Projects, series and wiki had *no* search at all and gained one. **(2) One spec, every index.** Grid cards and list rows share a single set of metrics (12px radius, 20px card padding, 6px topic dot replacing the full-width `.fc-bar`, breadcrumb path where a bare slug used to be, bordered meta footer; rows at 18px padding on `1fr/140/100/70` columns). The accent bars came off public list rows because the topic column already carries that colour — two channels saying the same thing. Hover now takes the *item's* topic accent via a `--item-acc` custom property rather than the section's, so on a mixed index the row you're pointing at says what it is about. **(3) The searching state pairs results with a link-graph panel** reading `/api/graph` — the same edges `/graph` draws, not a similarity measure invented here that could disagree with it. It centres on the top hit and follows whichever result you hover or focus, names the document it's centred on, and states each neighbour's reason from the edge kind ("shared tags · rust, parsing", "same series thread"). A document with no edges says so rather than rendering an empty ring. Two CSS-architecture notes worth keeping: `_admin.scss` is `@use`d *after* `_content-lists.scss`, so the public-table rules had to compound both classes (`.post-table.post-table--public`) to win on specificity rather than order — and that in turn outranked the mobile overrides in `_responsive.scss`, which had to be compounded to match (the file already carried a comment warning about exactly this trap). |
| 034 | 2026-08-10 | **Navbar rebuilt flat: one control family, no collapsible widget tray, and the layout itself moved into admin settings** | ✅ | The old bar carried three corner radii and two control heights — 6px section pills, a 100px capsule around the widget tray, and 50% circles for the cells inside it — so it read as boxes inside a box. The rebuild gives links, icon buttons, search and the admin CTA one shared height and corner (`--nav-ctl-h` / `--nav-ctl-r` on `.nav-inner`), which is what makes the bar look simpler without removing anything from it. The collapsible tray is gone entirely rather than restyled: its expand/collapse state machine (`open` + `railVisible` + a `TRAY_CLOSE_MS` timer + an outside-click handler) existed only to fit widgets into a fixed-width capsule, and with widgets sitting directly in the bar there is nothing to expand into. That deletion cascades — `NAVBAR_WIDGETS`' `tray` flag and `NavbarWidgetConfig.showCollapsed` describe a distinction that no longer exists, `trayWidgetIds`/`collapsedWidgetIds` differed *only* by that distinction and merge into `widgetsForSide`, and every widget's `*Compact` export collapses into its single form. In exchange the config gained the axes the flat layout makes meaningful: `side` (left cluster or right), `hideOnNarrow` (bar width is now genuinely scarce), per-section `enabled`/`order`/`label`, and a `layout` block for link style, density, corner radius, dividers, hide-on-scroll and how the admin entry point appears. `readNavbarSettings` fills every absent field from defaults and range-checks each enum, so settings written by the tray-era layout load unchanged instead of needing a migration. The settings page gained a live preview strip, which is the one *addition*: widgets used to collapse into a fixed-width capsule, so enabling another cost nothing visible, whereas flat every widget spends real bar width against the section links — the owner should see that trade while making it. The preview renders inert samples rather than the live widget components, since a preview that runs timers, polls notifications and applies session themes while you are only auditioning a layout would be acting on the site rather than describing it. |
| 033 | 2026-08-08 | **`/discover` — semantic neighbours served from pgvector, reported against an exhaustive scan run in the same request** | ✅ | The product half is unremarkable: a document's own stored chunk vectors are averaged into a centroid and searched with `<=>` through migration 0013's existing HNSW index, so no embedding-provider call happens at query time and Discover works for any document that has been embedded. The interesting half is the honesty check. An ANN index makes exactly one trade — it compares a fraction of the corpus, and may therefore miss a true neighbour — so reporting the speed without the recall reports half of a trade-off. Every request therefore runs the query a *second* time inside a transaction with `enable_indexscan`/`enable_bitmapscan` off, which forces a sequential scan and makes that answer exact by construction; `recall@k` is the overlap between the two, and the exact ranking is returned so the UI can show what the index missed and where the cut fell. Both are real per-request measurements, not fixtures: at `k=5` the seeded corpus reports 100%, at `k=12` it reports 83% with two named misses. Deliberately *not* the approach the source mockup used — `marginal`'s `discover.html` builds an HNSW in JavaScript and animates a steppable trace through its layers, which is the right call when there is no real index to point at, and the wrong one here: a hand-rolled JS reimplementation can drift from the pgvector index actually serving the results, which is precisely the failure that mockup's own README says these pages exist to prevent. `hnsw.ef_search` is set explicitly per transaction (via `set_config` with a bind parameter, not a formatted `SET LOCAL` string) and reported, since it *is* the speed/recall dial. Degrades rather than fails: embeddings are opt-in, so a corpus with none falls back to tag overlap and the panel says which signal produced the list. `k` is clamped to 12 — the exhaustive scan is linear in the corpus, so an unbounded query-string `k` would be a free way to make every request expensive. |
| 032 | 2026-08-08 | **`[[wikilinks]]`, backlinks, and `/graph` — the digital-garden substrate (ROADMAP Phase 13)** | ✅ | Wikilink syntax is comrak's own `wikilinks_title_after_pipe` extension, not a pre-pass of our own, so the syntax inherits the inline parser's rules for free — a `[[…]]` inside a code span or fence stays literal, which a regex over the raw source would happily rewrite into a link (a post *about* wikilink syntax has to be able to show the syntax). The resulting `NodeValue::WikiLink` nodes are replaced in the AST with inline HTML built from a resolved target, because comrak renders `href="{raw slug}"` and a raw slug is not a URL on this site. Resolution goes through a new `LinkTargets` port with an in-memory `SlugIndex` impl: the renderer is pure and synchronous, and the caller already knows the candidate set, so it builds the lookup once instead of one query per link. `domain::public_path` (kind + slug + metadata → URL) is the one routing rule both this and the frontend's `cmsPages.publicDocPath` implement — two copies, because the renderer bakes hrefs into stored HTML server-side while the admin builds links in the browser. **A link to a page that doesn't exist yet is a normal state**, not an error: it renders as a non-clickable `<span class="wikilink is-unresolved">` plus a diagnostic, and `document_links` stores the target as a **slug rather than a foreign key** so the row can exist before its target does — which also means the graph's join-by-slug picks the edge up the moment the target is written, with no backfill. The one thing that *does* go stale is the referrer's cached `body_html`, so `SaveDocument` re-renders the pages linking to a slug when that slug is **created** (only on creation — a later save of the same document changes nothing about whether its slug resolves). `/graph` derives four edge kinds in `domain::graph` (authored link > wiki chapter > series order > shared tags, strongest wins per pair): tag edges need **two** shared tags, because one is near-universal in a focused blog and would draw a complete subgraph that hides the structure the graph exists to show, and a series is chained pairwise rather than cliqued because a six-part series is a chain, not a cluster. Note `:::hero` already claimed `[[…]]` as an accent-highlight marker; the two coexist only because directives are preprocessed to HTML before comrak parses, so a hero's brackets never reach the wikilink parser — pinned by a test, since nothing else would fail if that ordering changed. |
| 031 | 2026-07-25 | ⛔ superseded by ADR-054 · **Admin Analytics dashboard gained a "System" tab** (host CPU/memory/disk/network) via a self-contained `sysinfo`-backed background collector (`infra::system_metrics`), not `node_exporter`/Prometheus | ✅ | ADR-023 already made the Prometheus/Jaeger/Grafana stack opt-in, and most deployments (including this one) don't run it — requiring it just for one dashboard tab would've made the tab itself opt-in too. A `tokio::spawn`'d `Collector` refreshes `sysinfo::System`/`Disks`/`Networks` every 2s and keeps a 60-sample in-memory ring buffer (`SystemMetrics`, added to `AppState` alongside `RequestLogWriter`/`NotificationHub` — same "background task behind a cloneable handle" shape both already use); `GET /admin/analytics/system` just reads the latest snapshot, no per-request `/proc` work. History is unpersisted and resets on restart — acceptable for a live system dashboard, unlike `page_views`/`request_logs`. The design mockup's "CPU BY MODE" stacked user/sys/iowait/idle chart isn't implemented: the collector only tracks aggregate CPU%, not per-mode jiffies, so a stacked breakdown would be fabricated rather than real; the frontend shows a plain CPU history bar instead, matching what's actually collected. |
| 030 | 2026-07-19 | **Follow-up on ADR-029's deferred items — did the two with real payoff, explicitly skipped the third** | ✅ | `analytics::title_map` deleted its raw `sqlx::query_as` against `documents` and now composes `SharedContentRepo::list_published_posts`/`list_published_by_kind("project")` instead — no new port needed, it's exactly the read `ContentRepository` already serves. `api/admin.rs`'s `reorder_series`/`reorder_book` validation (blank-name/empty-list/self-parent checks) extracted into `app::content_ordering::{ReorderSeries, ReorderBook}` behind a new `ContentOrderingRepository` port, `PgContentOrderingRepository` delegating to the existing unchanged SQL — same shape as ADR-028/029's extractions, with 7 new unit tests against a fake. Explicitly **not** done: wiring every remaining repo (comments, revisions, media, reactions, site settings, AI chat, notifications, subscribers) through `AppState` instead of per-handler `Pg*Repository::new(pool.clone())`. On inspection this would touch ~30 call sites across 8+ files for no functional gain — none of these are trait objects (the ports use `async fn` in trait, not object-safe without boxing, same reason `SharedContentRepo` is a concrete type not `dyn ContentRepository`), so moving construction into `AppState` wouldn't add testability or swappability, only code motion. `SharedContentRepo` earns its place in `AppState` because it wraps a *cache*, not because DI-through-state is inherently better than constructing at the call site — a distinction worth stating explicitly so it isn't "fixed" again later without re-deriving this reasoning. |
| 029 | 2026-07-19 | **Backend audit fixes** (login rate limiting — superseded by ADR-044, 1-day JWT expiry, `AssembleDocumentDetail` use case + `DocumentAdjacencyRepository` port, silent-failure logging, dedup, `try_join!` for the analytics dashboard, +19 tests) | ✅ | Follow-up from a self-run architecture/security/code-quality/test-coverage audit (4 parallel review passes) after ADR-028 closed the roadmap's tracked known gap. `api::content`'s `assemble_detail`/`wiki_neighbors` had the same shape ADR-028 already extracted for save/duplicate — real kind-branching logic calling raw `PgPool` free functions — so it got the same treatment: `app::document_detail::AssembleDocumentDetail` + a new `DocumentAdjacencyRepository` port, with `PgDocumentAdjacencyRepository` delegating to the existing (unchanged) SQL. `/api/auth/login` was the one public write endpoint without the `RateLimiter` every other one already has — now at 5/min per IP, matching newsletter subscribe. JWT expiry cut from 7 days to 1: there's no logout/revocation path by design (stateless JWT, ADR's own auth decision), so a compromised token's blast radius is bounded by shortening its lifetime rather than adding a session store. Deliberately NOT done in this pass (tracked as future work, not urgent): splitting `AppState`'s ad-hoc per-handler repo construction into consistently-injected ports, moving `api/analytics.rs`'s one raw-SQL `title_map` query behind a port, and further shrinking `AppError`'s `sqlx`-typed surface in `app::ports`' DTOs — all real but larger surgery than this pass's scope. |
| 028 | 2026-07-19 | **Closed the hexagonal-refactor known gap (ROADMAP §13)**: `app/document_use_cases.rs` (`SaveDocument`/`DuplicateDocument`, ports as constructor args); `domain::DomainError` with no `sqlx` dependency, converted into `AppError` at the `app`/`infra` boundary; `ContentRepository`'s slug-taking methods now take `&Slug`, not `&str`; `testcontainers`-backed integration tests (`backend/tests/repo_integration.rs`, real `pgvector/pgvector` + migrations) for filters/pagination/FTS; `BIND_ADDR`/`JWT_SECRET`/`ADMIN_USERNAME`/`ADMIN_PASSWORD` consolidated into `Config`/`config::jwt_secret()`. Also split `frontend/styles/globals.scss` into 16 `@use` partials (byte-identical compiled CSS, verified via `sass` diff) | ✅ | The §2 diagram's "application: use cases" box was aspirational until this pass — handlers called `infra::repo` directly and `domain` transitively depended on `sqlx` through the shared `AppError`. Scoped to what the 2026-07-12 audit (ADR-022) explicitly deferred; the diagram in §2 needed no changes since it already drew the target shape. |
| 027 | 2026-07-18 | **Retrieval search moved onto `rig-postgres`'s `PostgresVectorStore::top_n`, replacing the hand-written `<=>` cosine query ADR-026 phase 4 actually shipped with** | ⛔ superseded by 042 | ADR-026's title named `rig-postgres` as the intended vector store, but phase 4 shipped a hand-rolled `document_embeddings.embedding <=> query_embedding` query joined against `documents` for title/slug attribution instead — `rig-postgres` was added for real once checked against the actual crate source. `top_n`'s query (`SELECT id, document, distance FROM <table> ...`) has no join and hardcodes those column names, so attribution can't be looked up at query time anymore: migration `0013` gained a `document jsonb` column (`{chunk_text, title, slug}`, see `embeddings_repo::StoredDocument`) stamped onto every row at write time, and `pipeline::reembed_document`/`reembed_all` now take `title`/`slug` to populate it. No staleness risk from denormalizing: every save re-embeds unconditionally already, so a title-only edit refreshes this for free on its next save. The embedding *write* path (`embeddings_repo::replace_embeddings` — chunk, embed, atomic delete-then-insert) stays hand-written; `rig-postgres` has no equivalent to that per-document-locked replace, so only the *search* side (`infra::ai::embeddings::search_similar`, provider-dispatched same as `RigEmbeddingProvider::embed`) moved. `PgSearchFilter::eq("model", ...)` still filters to the currently-configured embedding model — it builds its condition from a literal column name, which matches the existing `model` column unchanged. |
| 026 | 2026-07-18 | **RAG over the full content corpus, on `rig-core`/`rig-postgres` (Rust) — not a Python LangChain/LangGraph sidecar; replaces the hand-written `AiProvider` clients from ADR-025** | ✅ | Owner wanted real retrieval (the AI grounded in actual post content, not a flat titles+summaries dump) and wanted it in-process/Rust, not a second language/service — ruling LangChain/LangGraph back out for the same modular-monolith reason ADR-025 gave, just via a Rust-native framework instead. `rig-core` (7.6k★, 24+ provider integrations, sqlx-based `rig-postgres` vector store) doesn't have the "immature single-maintainer SDK" problem that ruled out per-provider crates in ADR-025 — that objection was about thin wrapper crates around one vendor's API, not a framework layer with its own real adoption. Phased: (1) `pgvector/pgvector:pg17` image swap + `document_embeddings` table, dimension fixed at **1024** not the more common 1536 — Voyage AI's Matryoshka models only accept a discrete `output_dimension` of {256, 512, 1024, 2048}, while OpenAI's `text-embedding-3-*` can truncate to any value up to native size, so 1024 is the largest both configurable embedding providers can actually produce; (2) swapped `infra::ai::{anthropic,openai}.rs`'s hand-written clients for `rig-core`'s, same `AiProvider` port, zero call-site changes; (3) heading-first markdown chunker + `EmbeddingProvider` port (Voyage/OpenAI, independently configurable from the chat provider — Anthropic has no embeddings API) + a fire-and-forget re-embed hook on every `admin::save`, plus `POST /admin/ai/reindex` to backfill; (4) `build_site_context()`'s flat per-document listing replaced by real top-k cosine-similarity retrieval (`document_embeddings.embedding <=> query_embedding`) feeding chat and whole-document suggest; (5) `embedding_settings` admin UI, same masked-key/provider-switch pattern as the existing AI settings page. Retrieval failure (unconfigured or erroring embedding provider) always degrades to "no site context," logged, never a broken chat/suggest request — an enhancement, not a hard dependency. |
| 025 | 2026-07-17 | **AI integration: local grammar checker (harper-core), an `AiProvider` port + admin settings, editor BubbleMenu actions, and persistent Cmd+K chat — no LangChain/LangGraph/RAG** | ⛔ superseded by ADR-026 (RAG/`rig-core`) for the `AiProvider` client + no-RAG parts; grammar checker and Cmd+K chat infrastructure stand | Admin-only, phased, each phase committed independently. **Grammar** (harper-core, not `AiProvider`): always-on, free, local — reserves the paid AI path for judgment calls. Prose gets inline `Decoration`-based underlines; directive-body text (node attrs, not child text — structurally outside what a `Decoration` can address) surfaces in the diag sidebar instead. **`AiProvider`**: `async fn complete` in a trait, not stored as `dyn AiProvider` in `AppState` — async-fn-in-trait isn't object-safe on stable Rust without boxing every future, and the provider is chosen per-request from stored settings anyway, so `infra::ai::complete` matches on the configured kind. Hand-written `reqwest` clients per provider (Anthropic, OpenAI, and an "openai-compatible" kind sharing the OpenAI client with a configurable `base_url` for self-hosted models) — not an SDK crate; the unofficial Rust SDKs are pre-1.0, single-maintainer, the same red flag `tree-sitter-sql` demonstrated earlier in this project. `tools`/`AiOutcome::ToolCall` exist in the port shape now, unused until a future `rmcp`-based MCP phase, so that phase is additive rather than a breaking signature change across every call site. The API key never round-trips: `GET /admin/ai/settings` returns a masked copy, `PUT` only overwrites it when a real new value is submitted, and an `ANTHROPIC_API_KEY`/`OPENAI_API_KEY` env var overrides the stored key for anyone who'd rather it never touch the DB. A provider 429 gets its own `AppError`/`ApiError` variant (`AiRateLimited`) passed through as a real 429, instead of folding into the generic provider-failure 502 — "wait and retry" is different advice than "check your key," and conflating them was a real bug caught in testing. **Explicitly not adopted**: LangChain/LangGraph (Python/JS-native; the only Rust port is the same immature single-maintainer situation already ruled out for the provider SDKs, and bringing in the real thing would mean a second language/service, which contradicts this app's modular-monolith constraint) and RAG/vector retrieval (a flat titles+summaries+tags prompt block is sufficient at this site's scale — dozens to low hundreds of documents — revisit only if the corpus grows into the thousands). Both stay explicitly open for later, not ruled out forever. |
| 024 | 2026-07-17 | **Nested wiki/book chapters (`Kind::Wiki`) via a `parent`-slug pointer chain in `metadata.wiki`, not a new table** | ✅ | GitBook-style docs (e.g. security-research notes) need arbitrary-depth chapter trees with a persistent tree sidebar, not flat/single-level like series. Mirrors series' proven `{name, part}` jsonb-first pattern one level deeper: `{book, parent, order}`, where `parent` is another chapter's slug (`null` = book root) — nesting depth is just how long that chain runs, so going deeper later needs zero migration, only a v1 admin-UI depth cap (`MAX_DEPTH = 1`, i.e. chapter → sub-chapter). Reorder (`repo::set_book_order`) stays one atomic statement like `set_series_order`, but uses `jsonb_to_recordset` instead of parallel `UNNEST` arrays since `parent` is nullable per-row. Whole-book prev/next and the admin tree editor both fetch one flat, non-recursive query and walk it in-process (`domain::wiki::{build_tree, dfs_flatten}` / `lib/adminWiki.ts`) rather than introduce this codebase's first recursive CTE. Admin reordering is button-driven (▲▼ move, ⇤⇥ indent/outdent), following the precedent `ListEditor` set for `:::diagram-sequence` steps, not drag-and-drop — a tree move is order *and* depth at once, one level harder than the `@dnd-kit` 1-D series board already in use. |
| 023 | 2026-07-12 | **Observability (Phase 7): JSON logs in release, per-request correlation id, `/metrics` (Prometheus), OpenTelemetry traces over OTLP/gRPC — all env-gated, no infra required to run** | ✅ | `tracing` already existed but nothing exported it. `telemetry::init` now emits JSON in release (dev keeps ANSI pretty-print); every request gets an `x-request-id` (respecting one set upstream) attached to its span and echoed on the response; `axum-prometheus` exposes request count/latency/in-flight at `/metrics`, deliberately left out of Caddy's public routes and out of the visitor-analytics capture middleware (see §1, §13); `OTEL_EXPORTER_OTLP_ENDPOINT` turns on span export via the async `tonic` transport (not the blocking-reqwest default) — unset, it's a true no-op. `login`/`save`/`render` are `#[tracing::instrument]`ed as the first use-case-level spans. Kept deliberately separate from the Postgres-backed visitor analytics (`request_logs`/`page_views` → `AnalyticsDashboard.tsx`): different retention (durable BI vs. ephemeral debug traces) and different privacy posture. |
| 022 | 2026-07-12 | **Codebase audit: security hardening, error-handling, dependency/CI hygiene** — release-mode `JWT_SECRET` guard, origin-scoped CORS, `/uploads` CSP sandbox headers; replaced silent `unwrap_or_default()` error-swallowing with logged fallbacks across `theme.rs`/`subscribers.rs`/`feeds.rs`/`repo.rs`; deduped hex-color validation; Node 24 + eslint/tsconfig bumps; fixed the `deploy.yml` trigger (`main`→`master`, never fired); added `LICENSE`, `dependabot.yml`, this README | ✅ | A pass explicitly scoped to quick, verifiable fixes — not the deeper hexagonal refactor tracked in ROADMAP §13's "Known gap" section, which needs a dedicated pass. |
| 021 | 2026-07-12 | **Topic colors are a fixed hex per topic, not derived from the active theme** | ✅ | A topic's color is its identity — how a reader recognises "this is a security post" across every list/badge — so it must stay constant across themes. Three curated topics previously borrowed theme accent vars (`var(--acc)`/`var(--blue)`/`var(--purple)`), so the same topic rendered differently depending on the active palette; unified onto the `$topics` SCSS map's hex values everywhere (`lib/topic.ts`, `.t-*` classes, admin settings page). |
| 020 | 2026-07-12 | **Syntect code highlighting emits classed spans, not inline RGB from a fixed `Theme`** | ✅ | The renderer previously baked one syntect theme's literal `#rrggbb` colors into `style=` attributes on every token, so code blocks looked identical regardless of the visitor's light/dark mode or selected theme family. Switching to `line_tokens_to_classed_spans` (CSS classes consumed by theme-var-driven SCSS) lets code highlighting follow the active theme like the rest of the page. |
| 019 | 2026-07-12 | **Navbar widget tray gains `showInAdmin` per widget**, independent of the public-site enabled/collapsed flags | ✅ | Some widgets (theme preview) make sense on the public site but would fight the persistent site theme set in Settings → Theme if also shown in the admin panel; a third boolean per widget config, defaulted per-preset, lets each surface opt in independently instead of one flag serving two purposes. |
| 018 | 2026-07-11 | **DB-backed theme families (7-family roster) + custom themes + per-page-family overrides, two-pane admin editor** | ⛔ superseded by 056 | Extends ADR-006/016: `site_theme` grew a `mode` (light/dark/auto) and `family_overrides` (per-family snapshot of page overrides, so switching families back and forth doesn't lose each family's customisation); `custom_themes` lets the owner define a palette from four colors, stored in `site_settings` and applied before first paint identically to a built-in. The admin theme page was rebuilt as a two-pane editor (family picker + live preview) to hold the larger surface area without becoming unreadable. |
| 017 | 2026-06-29 | **Document revision history** — snapshot on every save (`document_revisions`), deduped + newest-50 retained; **restore is client-side** (load snapshot into editor → user saves) | ✅ | Durable, diffable version history beyond local autosave. Snapshot-on-save keeps the write path simple; non-destructive restore means a restore is just another edit (auto-snapshotted). Linked by stable `documents.id`. |
| 016 | 2026-06-28 | **TipTap WYSIWYG editor serializing to Markdown** + **`StorageBackend` port** (local-disk image uploads via `POST /api/admin/upload`, served at `/uploads/*`) | ✅ | Keeps `body_markdown` + the `:::`/syntect render pipeline as source of truth; `:::` directives are custom editor nodes storing raw source losslessly (structured forms layered on top). Storage is a port so object storage can swap in later (rule of three deferred — one impl now). |
| 015 | 2026-06-28 | **Self-hosted, DB-backed comments** (`comments` table + `/api/posts/{slug}/comments`), not Giscus | ✅ | Keeps the CMS fully self-contained — no GitHub dependency. Flat + unauthenticated for now; moderation/threading are additive. |
| 014 | 2026-06-28 | **`:::` block directives + attributed code fences rendered server-side** (syntect line numbers/highlight); `featured`/`series` live in `documents.metadata` | ✅ (`series` ⛔ moved to its own table, ADR-050) | Reuses NotiQ's component library across posts/projects (ADR-007) with zero schema churn; directive HTML is themed via CSS variables. Interactivity is attached client-side by `DocInteractive`. |
| 013 | 2026-06-28 | **Split architecture: Rust axum JSON API (`backend/`) + React/Next.js/TS SPA (`frontend/`)**, JWT auth. ⛔ supersedes ADR-009 + ADR-012 | ✅ | Leptos is pre-1.0 (breaking churn); React+TS gives stability + huge ecosystem (incl. TipTap for WYSIWYG) + clean front/back separation. Rust domain/infra/repo/render/auth/mailer/subscribers/migrations all reused behind the API. |
| 012 | 2026-06-28 | UI stays Leptos + SCSS; no React/Tailwind/UI-kit | ⛔ superseded by 013 | Reversed — owner chose React+TS (Leptos pre-1.0 stability concern). |
| 011 | 2026-06-28 | sqlx **runtime-checked** queries (`query`/`query_as`), not compile-time `query!` macros | ✅ | Compile-time macros couple every build to a live DB and slow iteration. Correctness via integration tests instead. |
| 010 | 2026-06-27 | **Newsletter in the MVP** — subscribers + email-on-publish (double opt-in) via a transactional email provider | ✅ | Owner wants subscribers notified from launch. Send via provider API (deliverability); send off the publish path. |
| 009 | 2026-06-27 | Frontend = full Leptos (SSR + hydration) on axum; `cargo-leptos` build | ⛔ superseded by 013 | Was: one cohesive Rust full-stack. Reversed — Leptos pre-1.0 stability; moved to React/Next + Rust JSON API. |
| 008 | 2026-06-27 | Responsive, **mobile-first** baseline; first-class mobile reading experience | ✅ | A blog is read on phones; readability + responsive layout are MVP requirements, not polish. |
| 007 | 2026-06-27 | Project case studies composed from a reusable block/directive library (not bespoke per-project HTML) | ✅ | Any new project reuses NotiQ's components; the same directives also enrich posts. |
| 006 | 2026-06-27 | CSS-variable theming: light/dark + presets + per-topic accents; NotiQ green default | ✅ | A theme is just a token map; cheap + extensible. Topic color = page identity. |
| 005 | 2026-06-27 | MVP includes own-built minimal auth + browser editor (Phase 2.5) | ✅ | Author posts in-browser at launch; auth is the best full-stack learning. |
| 004 | 2026-06-27 | Hosting: single VPS + Caddy + docker-compose + GitHub Actions CD | ✅ | Full control, cheap, good ops/infosec practice. No AWS needed. |
| 003 | 2026-06-27 | Modular monolith, hexagonal architecture (not microservices) | ✅ | One developer, one deploy; microservices are the *NotiQ* showcase, not this app. |
| 002 | 2026-06-27 | DB-backed CMS; browser-admin authoring; **Postgres is sole source of truth** | ✅ | Dropped git/file markdown ingest (user). Simpler; backups + revision history replace git history. ⛔ supersedes the earlier hybrid-markdown idea. |
| 001 | 2026-06-27 | Frontend = `maud` (SSR) + HTMX; no Leptos in MVP | ⛔ superseded by 009 | Was: best SEO/simplicity for a content site. Reversed — owner chose full Leptos for one cohesive Rust stack. |

When a decision changes, add a new row (don't rewrite history) and mark the old one
⛔ superseded.
