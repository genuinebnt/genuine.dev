# genuine.dev — documentation index

Entry point for the project. Everything you need to understand, run, and continue
the project lives in this `docs/` folder. **Last updated: 2026-08-08.**

> **Project status: ✅ MVP COMPLETE.** React/Next frontend + Rust JSON API. Write in
> the browser admin; Postgres is source of truth. See [BUILD-STATE.md](BUILD-STATE.md)
> for resume notes and [ROADMAP.md](ROADMAP.md) §9 for the over-engineering plan
> (what's shipped vs what's next).

## What this project is
A Rust full-stack **portfolio + technical blog**, built as a **DB-backed CMS**.
You author posts in a browser admin (Postgres is the single source of truth). The
MVP ships live to a VPS and lets you write and publish posts. Long-term it grows
into a feature-rich CMS (rich embeds, theming, comments, AI, more — see roadmap).

## Documentation map
| Doc | What it's for |
|---|---|
| [`../README.md`](../README.md) | Repo front door — quickstart, stack summary, links into this folder. |
| [IMPROVEMENT-PLAN.md](IMPROVEMENT-PLAN.md) | **Next-wave plan** (2026-11-02, planning only): per-item goal, precedent, data, API, risks, size, acceptance, and the recommended sequence. |
| [VOICE.md](VOICE.md) | How interface strings are written: sentence case, verb buttons, errors that say what to do next. |
| [ROADMAP.md](ROADMAP.md) | **The plan.** Tech stack, architecture, DB model, hosting, MVP milestones, post-MVP phases, theming, DevOps, extensibility. Start here. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | **Living architecture.** System / layer / flow / ER diagrams (Mermaid) + the decision log (ADRs). Kept in sync with the code. |
| [REACT-MIGRATION.md](REACT-MIGRATION.md) | **Migration record (ADR-013).** Leptos → Rust JSON API + React/Next. M1–M7 ✅ complete. |
| [PHASE4-UI-PARITY.md](PHASE4-UI-PARITY.md) | UI/UX target (the mockup's features) — now built on React per the migration plan. |
| [CHANGELOG.md](CHANGELOG.md) | Dated timeline of everything added to the project up to 2026-12-21 (frozen). Newer entries: [changelog/](changelog/README.md), one file each. |
| [adr/](adr/README.md) | Decisions after ADR 209, one file each (older ones: ARCHITECTURE.md §5). |
| [COVER-CONTACT-SHEET.md](COVER-CONTACT-SHEET.md) | **Cover animation contact sheet** — render, check and time every cover (`frontend/cover-sheet/`). |
| [WIKILINKS-AND-DISCOVERY.md](WIKILINKS-AND-DISCOVERY.md) | **`[[wikilinks]]`, backlinks, `/graph`, `/discover`** — the syntax, the four graph edge kinds, and how Discover measures its own recall (ADR-032/033). |
| [DOCUMENT-GRAMMAR.md](DOCUMENT-GRAMMAR.md) | **Logical document grammar (v3, EBNF)** for the CRDT WYSIWYG editor — every block directive folded into a Notion-style block model, plus the CRDT-primitive mapping and semantic invariants. |
| [CONTENT-BACKUP.md](CONTENT-BACKUP.md) | Sample-content switch and the GitHub content backup: layout, token scopes, restore steps. |
| [DISASTER-RECOVERY.md](DISASTER-RECOVERY.md) | **One-page runbook** to rebuild the site on a new VM, and what the monthly restore drill proves. |
| [UI-GUIDELINES.md](UI-GUIDELINES.md) | **Read before any UI change.** The layout rules, the checks behind them (`just check-ui`), and what they cannot see. |
| [THEMES.md](THEMES.md) | **Read before adding a theme, or a new part to any theme.** Everything a theme has, what each one does there, and how the list keeps itself complete. |
| [EDGE-COPIES.md](EDGE-COPIES.md) | Public pages kept near the readers by Cloudflare: what is kept, when copies go, how to switch it on; read before adding a public page, answer or table. |
| [SANDBOX.md](SANDBOX.md) | One-command dev sandbox for cloud and agent sessions (`scripts/sandbox.sh`): Postgres + pgvector, WASM, dev servers by pid, gotchas. |
| [RUNNABLE-CODE.md](RUNNABLE-CODE.md) | Runnable code blocks: how Run works, the sandbox runner, threat model, what is not built. |
| [EDITOR-CLAIMS-AND-CODE.md](EDITOR-CLAIMS-AND-CODE.md) | What the editor does about the facts and code in a draft: claim extractor and verifier, the claim index, "check against my other posts", "Test all blocks"; what is not built. |
| [AI-PROD-CHECKLIST.md](AI-PROD-CHECKLIST.md) | Manual AI checks to run on production after a deploy. |
| [COMPANION.md](COMPANION.md) | The movable reading pill and its Companion panel: AI helpers, reader tools, privacy, the public AI endpoint. |
| [AGENT-COMPANION.md](AGENT-COMPANION.md) | Proposed agentic writing and reading companion: architecture, safety, memory, project verdicts, phases, open questions (ADR-110). |
| [AGENT-PLAN.md](AGENT-PLAN.md) | Agent build plan: every capability as a section with approach, place in the stack and phased checklist; performance budgets and benchmark gates; what is scoped out; reusable crates, 21 more writing features, AgentSpec and packs, concurrency engineering (§33 to §37), the docked panel, sheet and jobs tray (§67), the Start a post flow and article checks (§68). The screens are on the `Agent` board and refresh boards 10 and 16 in `docs/redesign`. |
| [AI-LIVE-FLOWS.md](AI-LIVE-FLOWS.md) | Standing checklist: every AI entry point run through the real UI against a real provider on a long draft, what earlier runs missed, `frontend/parity/live/ai-flows.mjs`, how mocked runs differ from live ones, and the flows never run live. |
| [adr/2026-12-21-start-a-post.md](adr/2026-12-21-start-a-post.md) | Start a post (editor): five routes under `/admin/ai/start/*`, the trace rule as code in `domain::start_post`, flow state kept in the browser. Boards: `redesign/StartPost1-Flow`, `2-Draft`, `3-Phone`. |
| [adr/2026-12-23-read-what-a-suggestion-was-based-on.md](adr/2026-12-23-read-what-a-suggestion-was-based-on.md) | The line on a suggestion that names the pages, comments and files behind it, read from the run's own log. Board: `redesign/AssistantScreens.html`. |
| [adr/2026-12-23-a-step-shows-the-tools-it-needs.md](adr/2026-12-23-a-step-shows-the-tools-it-needs.md) | Which tools the assistant is shown in a step and how it opens the others; read before adding a tool. |
| [adr/2026-12-23-ai-requests-are-kept-one-by-one.md](adr/2026-12-23-ai-requests-are-kept-one-by-one.md) | What is written down about each AI request and what never is, behind Analytics → AI; read before calling a model from a new place or adding a background job. Board: `redesign/AiUsage.html`. |
| [adr/2026-12-23-where-the-time-of-a-visit-went.md](adr/2026-12-23-where-the-time-of-a-visit-went.md) | How each opened page is timed from the press to the drawn page, what is kept of it and what never is, behind Analytics → Speed; read before adding a page for readers or a request one waits for. Board: `redesign/SpeedPage.html`. |
| [adr/2026-12-23-a-busy-assistant-has-a-line.md](adr/2026-12-23-a-busy-assistant-has-a-line.md) | How a message waits for a free place when the assistant works on four requests: the server keeps the order, the tab keeps the words. |
| [adr/2026-12-22-interview-trace-rule.md](adr/2026-12-22-interview-trace-rule.md) | Interview in the chat (`/interview`): the `interview` skill and `interview.write_section`, sources read from the conversation's own messages, the trace rule shared with Start a post. |
| [adr/2026-12-22-proposals-are-checked-before-they-are-offered.md](adr/2026-12-22-proposals-are-checked-before-they-are-offered.md) | A runnable demo or Mermaid diagram the assistant proposes is checked first: the runner for code (`POST /admin/code/proposal`), the browser for diagrams. |
| [adr/2026-12-22-assistant-files-and-voice.md](adr/2026-12-22-assistant-files-and-voice.md) | Files and voice in the assistant: private attachments the model really sees, the microphone, where a recording goes, and why files count as outside text. Board: `redesign/AssistantFiles.dc.html`. |
| [adr/2026-12-22-drawings-keep-their-recipe.md](adr/2026-12-22-drawings-keep-their-recipe.md) | `:::flow`: a drawing stored as its boxes and arrows, drawn by the renderer for a wide and a narrow column, and changed by small edits. Board: `redesign/AskDrawing.html`. |
| [adr/2026-12-25-light-model-for-small-work.md](adr/2026-12-25-light-model-for-small-work.md) | Auto in Settings > AI: which model does which work, when the strong one takes over, and how the owner's thumbs move a kind of job |
| [adr/2026-12-25-asking-about-an-item-stays-with-the-item.md](adr/2026-12-25-asking-about-an-item-stays-with-the-item.md) | Ask on any item of a post is one small chat under it: versions, a field that improves them, stored with the post and kept out of the assistant's panel. Board: `redesign/AskOnItem.html`. |
| [adr/2026-12-25-the-fields-of-a-block-are-lines-of-the-message.md](adr/2026-12-25-the-fields-of-a-block-are-lines-of-the-message.md) | `/` in a message to the assistant: where Data, Style and Where of a block are kept and how they are read back; read before adding a field. |
| [adr/2026-12-25-the-words-of-a-message-are-what-it-points-at.md](adr/2026-12-25-the-words-of-a-message-are-what-it-points-at.md) | `@` in a message to the assistant: how posts, series and parts of a post are named, when they are read, and why nothing is kept beside the text; read before attaching something new to a message. |
| [adr/2026-12-24-a-photo-becomes-the-block-it-shows.md](adr/2026-12-24-a-photo-becomes-the-block-it-shows.md) | A photo of a sketch read into the block of its kind, what the author's line can and cannot decide, and why a chart never gets a guessed number; read before adding a kind. |
| [adr/2026-12-22-assistant-runs-the-code-it-fixes.md](adr/2026-12-22-assistant-runs-the-code-it-fixes.md) | `code.list_blocks` and `code.run_block`: the assistant runs a draft's code by number and tries a fix without saving; the runner's test task; a client may turn a card back. |
| [adr/2026-12-22-one-check-set-for-every-proposal.md](adr/2026-12-22-one-check-set-for-every-proposal.md) | `Tool::review` and `docs.check`: what a change would add to the whole document (blocks, heading order, contrast, motion, width) before its card is shown. |
| [adr/2026-12-22-review-says-what-it-did-not-check.md](adr/2026-12-22-review-says-what-it-did-not-check.md) | The publish dialog's "Not checked yet" group and `docs.review`: sources, other posts and code in one report that names its gaps. |
| [adr/2026-12-24-drawings-have-a-layout-for-a-phone.md](adr/2026-12-24-drawings-have-a-layout-for-a-phone.md) | A hand-drawn figure's second `<svg data-for="phone">`, which of the two is shown where, and why arrowheads are written once per colour. |
| [adr/2026-12-23-phone-reader.md](adr/2026-12-23-phone-reader.md) | Reading on a phone: `components/reader/`, side panels as pages beside the text, tables as entries, the `_phone-*.scss` layers. Board: [Refresh55-Phone-app.html](redesign/Refresh55-Phone-app.html), the phone site as a whole. |
| [adr/2026-12-23-phone-site-pages.md](adr/2026-12-23-phone-site-pages.md) | The public pages on a phone: `components/phone/`, tabs as pages one swipe apart (`PhonePages`), the graph on a phone, which side of the page is drawn, and what a phone leaves out. Same board as the reader. |
| [adr/2026-12-22-a-code-project-is-read-into-start-a-post.md](adr/2026-12-22-a-code-project-is-read-into-start-a-post.md) | Dropped source files as Start a post material: batched facts, quotes taken from the file, and what is not built yet. |
| [.claude/skills/agent-build](../.claude/skills/agent-build/SKILL.md) | Build protocol for the assistant: read the plan, board and code first, never build from memory, tick the checklist in the same change |
| [AGENT-ARCHITECTURE.md](AGENT-ARCHITECTURE.md) | Agent design in diagrams: components, one run end to end, state machine, retrieval and corpus graph, workers, web MCP, data model, trust boundaries, UI action layer and motion. |
| [AGENT-USE-CASES.md](AGENT-USE-CASES.md) | What the owner can ask the writing agent, request by request: tools, tier, phase, gaps. |
| [AGENT-CONTRACTS.md](AGENT-CONTRACTS.md) | Agent harness crates: layers, DDD mapping, wire contract and versioning, what a host registers (tools, roles, skills, prompts, specs). |
| [AGENT-REFERENCES.md](AGENT-REFERENCES.md) | What was read in established agent libraries (Swiftide, ADK-Rust, Claude Agent SDK, Pydantic AI), what we adopted or rejected, and the review checklist. |
| [AGENT-INVARIANTS.md](AGENT-INVARIANTS.md) | Numbered promises the agent harness keeps, each citing the test that proves it; `scripts/check-agent-invariants.py` checks them in CI. |
| [backend/deny.toml](../backend/deny.toml), `scripts/check-skills.py` | CI policy for the agent work: licences, sources and which crates may use the database, model SDK and web framework; the assistant's shipped skills (`backend/src/infra/agent/domains/skills/`) have front matter, a Verification section and links that exist. |
| [AGENT-SPIKE.md](AGENT-SPIKE.md) | Agent P0 findings from reading dependency sources: rig-agent pause and cache points, migrator isolation, async traits, VM size. |
| [AGENT-GUIDE.md](AGENT-GUIDE.md) | Using the assistant day to day: modes, accept and undo, commands, memory, workflows, cost, where to look when something is wrong, what it can build. |
| [AGENT-OPS.md](AGENT-OPS.md) | Running the assistant: switches, limits, reading a run, rolling back, backups, environment, tests worth knowing. |
| [AGENT-TOOLS.md](AGENT-TOOLS.md) | Every tool and `:::` block the assistant can use, and when it asks. Written from the code (`just agent-docs`). |
| [SETTINGS.md](SETTINGS.md) | Every settings section and setting, with its address. Written from the code (`just agent-docs`). |
| [AGENT-THREATS.md](AGENT-THREATS.md) | Agent threat model working copy with statuses and a review checklist. |
| [AGENT-ROLLOUT.md](AGENT-ROLLOUT.md) | Agent rollout stages, exit checks, rollback and kill criteria. |
| [PUBLISH-TO-GITHUB.md](PUBLISH-TO-GITHUB.md) | Setup and behaviour of the public GitHub mirror (Settings → Publish). |
| [BLOG-PAGES-PLAN.md](BLOG-PAGES-PLAN.md) | **Planned, not built.** Six pages from the v5 mockup (series, archive, newsletter, topic page, like + GitHub-Discussions comments), preceded by aligning the blog with the genuinebasil.dev family look. Visual target: [mockups/blog-mockups-v6/](mockups/blog-mockups-v6/). |
| [COMMENTS.md](COMMENTS.md) | Comments under posts (GitHub Discussions): setup, moderation, developing without GitHub. |
| [redesign/Refresh58-Follow.html](redesign/Refresh58-Follow.html) | The Follow page: newsletter and feeds in one place, what leads there and which addresses moved. Code: `frontend/components/follow/` (ADR 2026-12-23-follow-page). |
| [redesign/Refresh57-Festivals.html](redesign/Refresh57-Festivals.html) | Festivals and seasons: the rules, the ten approved drawings. Code: `frontend/lib/festival/` (ADRs 2026-12-23-festival-drawings, 2026-12-23-festival-dates-that-move, 2026-12-23-festival-dates-written-down, 2026-12-23-festival-layers-and-phones, 2026-12-23-festival-tools-and-progress-line, 2026-12-23-festival-ice-from-photographs, 2026-12-23-festival-search, 2026-12-23-festival-one-close-group, 2026-12-23-festival-what-falls-where, 2026-12-23-festival-whole-admin, 2026-12-23-festival-longer-scenes and 2026-12-24-festival-small-things). |
| [redesign/Refresh59-All-year-scenery.html](redesign/Refresh59-All-year-scenery.html) | Scenery for the whole year (twelve, from Fantasy quest to Overgrown city): the approved drawings and how one is picked. Code: `frontend/lib/festival/`, `frontend/lib/scenery.ts` (ADRs 2026-12-23-all-year-scenery and 2026-12-23-scenery-is-the-owners-choice). |
| [redesign/CODEBASE.md](redesign/CODEBASE.md) | **Proposed, not built (2026-12-13).** Multi-file code project block for posts: reader, editor, storage format and parser change, runnable projects, open questions. |
| [redesign/PROGRESS.md](redesign/PROGRESS.md) | **Start here when resuming the redesign build:** what's done, what's in progress (CI/CD), the next steps and the owner's standing rules. |
| [redesign/IMPLEMENTATION.md](redesign/IMPLEMENTATION.md) | **Build plan for the redesign:** board → route → reuse → backend work, removals, phased order. |
| [redesign/](redesign/README.md) | **Proposed, not built (2026-11-01).** Full redesign in anneal's design system: public pages, admin, block editor, graph and Discover, component kit. Source for the live canvas; read its README first. |
| [mockups/ui-ux-mockup.html](mockups/ui-ux-mockup.html) | Interactive UI/UX mockups — all screens, light/dark + theme presets + per-topic accents. Open in a browser. Predates several shipped changes (theme roster, topic colors); treat as historical reference, not a spec to match. |
| [mockups/notiq_portfolio.html](mockups/notiq_portfolio.html) | The design-system source (colors, type, components) and the first project case study. |
| [`../CLAUDE.md`](../CLAUDE.md) | Coding conventions, architecture rules, project structure, self-review + documentation discipline. |

## How to pick this up later (onboarding)
1. **Read** [ROADMAP.md](ROADMAP.md) §1–§2 (decisions + shipped inventory) and
   [`../CLAUDE.md`](../CLAUDE.md) (how the code is organized and written).
2. **Skim** [changelog/](changelog/README.md) and [CHANGELOG.md](CHANGELOG.md) to see what's been built and when.
3. **Open** [mockups/ui-ux-mockup.html](mockups/ui-ux-mockup.html) for design-system context (historical, not a current spec).
4. **Build / run** — see below.

### Prerequisites
- Rust 1.93+ (edition 2024)
- Node 22+ and npm (Docker images and CI run Node 24 LTS)
- Docker + Docker Compose (Postgres). `just` recommended (`brew install just`).

### Run locally
```bash
cp .env.example .env    # first time only
just setup              # sqlx-cli + npm install (first time)
just dev                # Postgres + migrate + seed + backend :3001 + frontend :3000
```
- **Site:** http://localhost:3000 · **API:** http://localhost:3001/healthz
- **Admin:** http://localhost:3000/admin/login — dev credentials `admin` / `admin`
- After directive/seed changes: `just seed-refresh`
- Quality gate: `just ci-local`

### Deploy to production (single VPS)
Full runbook: [DEPLOY.md](DEPLOY.md). Deploying from Settings → Deploy (host agent) is set up in DEPLOY.md, "Deploy from the admin UI".
1. **CI/CD:** `.github/workflows/ci.yml` checks every push and PR. On `master` it builds the images
   (`ghcr.io/genuinebnt/genuine.dev-{backend,frontend}:<sha>`); once every check passes, it tags them
   `latest` and runs `deploy <sha>` on the VPS over SSH with a forced-command key, the same pipeline as
   anneal. The owner-only setup (key, three secrets) is DEPLOY.md "One-time setup". CI also fails a
   migration that edits an applied one or destroys data without `-- allow-data-loss: <why>`.
2. **On the VPS** (user `deploy`, shared with anneal): the checkout at `~/genuine.dev` + a host `.env` with `POSTGRES_PASSWORD`,
   `SITE_URL=https://blog.genuinebasil.dev`, `DOMAIN=genuinebasil.dev`, `JWT_SECRET`, `ADMIN_USERNAME`,
   `ADMIN_PASSWORD` (required: no prod default). Mount `./uploads` (chowned to 65532) so uploads survive
   redeploys.
3. **`deploy/deploy.sh <sha|latest>`** (`just prod-deploy`) is the only deploy path:
   - Checks out the commit, backs up Postgres, pulls the images and replaces the services one after another so
     that the site keeps answering (DEPLOY.md, "What a reader notices").
   - If `gateway/Caddyfile` changed, validates it and has the running gateway read it (it also fronts anneal, cv
     and the landing pages).
   - Rolls back automatically when the new version is unhealthy and the release added no migration.
4. **DNS:** Cloudflare A record at the VPS (proxied). Caddy provisions TLS.
5. **Backups:** `scripts/backup.sh` writes `backups/` (newest 14 kept). Every deploy runs it first; add
   a nightly cron and an offsite copy.
6. **Real email:** set `SMTP_*` and `MAIL_FROM` in `.env` (else emails are logged). Settings →
   Newsletter previews every email and sends a test to the `MAIL_FROM` address.
7. **Observability (optional):** the backend always exposes `/metrics`
   (Prometheus format) and can export traces over OTLP/gRPC. Neither is
   scraped or collected unless you also run the opt-in stack:
   `docker compose -f docker-compose.prod.yml -f docker-compose.observability.yml up -d`
   (Prometheus + Jaeger + Grafana, UIs bound to `127.0.0.1`; reach them over
   an SSH tunnel), then set `OTEL_EXPORTER_OTLP_ENDPOINT=http://jaeger:4317` on
   the backend service. See ARCHITECTURE.md ADR-023.

### Migrate to a new server
The stateful things to move are the **Postgres DB** (named `pgdata` volume), the
**uploaded media** (`./uploads` bind-mount, untracked by git/DB), and the host
**`.env`** secrets. Caddy re-obtains TLS certs on the new box, so its volumes
aren't copied.

1. **New server:** run `scripts/server-setup.sh` as root (installs Docker +
   compose, firewall, swap, unattended-upgrades), then clone the repo.
2. **Old server:** `just prod-export` → writes `genuine-migration-<ts>.tar.gz`
   (DB dump + uploads + `.env`).
3. **Copy it over:** `scp genuine-migration-*.tar.gz deploy@NEW_IP:~/genuine.dev/`
   (SSH to the origin IP, not the Cloudflare-proxied hostname).
4. **New server:** `just prod-import genuine-migration-*.tar.gz` — restores `.env`
   + uploads, brings Postgres up alone, restores the dump *before* the backend
   starts, then builds/starts the full stack.
5. **DNS cutover:** repoint the Cloudflare A record at the new IP.

> Publishing workflow: log into `/admin`, write/publish — the post goes live and
> confirmed subscribers are notified. (No git/markdown step; Postgres is the source of truth.)

## MVP at a glance — ✅ complete

Phases 0–2.5 and React migration M1–M7 are done, including a real SMTP mailer
(not just the dev logger). Remaining MVP gap: a verified first production deploy.

**What to build next:** [ROADMAP.md](ROADMAP.md) §8–§9 — phased over-engineering
(Phases 4–15) with ✅/⬜ status on each feature.
