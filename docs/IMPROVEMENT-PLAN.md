# Improvement plan (planning only, nothing here is built)

Written 2026-11-02. Linked from [ROADMAP.md](ROADMAP.md) and [INDEX.md](INDEX.md). It plans the next wave of features after
the redesign port. Nothing below is committed work: each item says what it needs, and the owner picks the order.

**Method.** Each item was checked against master (`7dcb989`) and against `genuinebnt/anneal` before being written, so "exists
today" lines are facts and "to confirm" lines are not. Sizes: **S** under a day, **M** one to three days, **L** a week or more.
Migrations are numbered from the next free number (0042 at time of writing; gaps 0025 and 0028 stay empty, never filled).
Every schema change is additive, and every item that ships UI gets a board first (project rule: never build from memory).

## Contents

0. Facts that shape the plan · 1. Recommended sequence and prioritised top 10 · 2. Discovery · 3. Author tools ·
4. Reliability · 5. Reading · 6. Reach · 7. Polish · 8. What else (8b: the four picked groups) ·
 10. UI/UX (10 to 10c) · 10b. Performance, privacy, content, community,
security · 10d. Blogger features · 10e. Code projects · 10f. Editor ideas (2026-12-19) · 10g. From the owner's feature lists · 11. Harper in the WYSIWYG editor · 12. ADR stubs · 13. Work packages

## 0. Facts that shape the plan

- **There are no reader accounts.** Auth is the owner's JWT. Readers are anonymous, or are newsletter subscribers
  (double opt-in, `subscribers`). Highlights (`lib/highlights.ts`), saved posts (`savedPosts.ts`) and read progress
  (`readHistory.ts`) live in the reader's own `localStorage` and the server never sees them. Syncing any of it needs an identity
  decision: **ADR-081 (proposed)**.
- **Much of the Author-tools list already exists.** Scheduling is a real lifecycle (migration 0019, `scheduled_at`, worker in
  `infra/scheduler.rs`) with a calendar (`/admin/calendar`, `lib/publishingCalendar.ts`). Private draft links exist
  (migration 0031, `/r/[token]`, `infra/reviews.rs`). Analytics already records referrer class/host and read depth
  (migrations 0007, 0021). A public status page exists (`api/status.rs`, `components/status/StatusCentre.tsx`). A service worker
  and `/offline` exist (`public/sw.js`). Per-post social card art exists (`app/social/[slug]`). **What changed** exists
  (`WhatChanged`, `document_changes`, migration 0037). Related posts exist but are **tag overlap only**
  (`infra/repo.rs get_related_posts`), not vectors. These items below are therefore "finish and connect", not "build from zero".
- **Backups exist but are not trusted yet.** `scripts/backup.sh` dumps before every deploy; nightly cron is a doc suggestion
  (docs/DEPLOY.md), offsite copy is manual, and nothing ever restores a dump to prove it works.
- **CI cost.** `ci.yml` already skips markdown-only changes (#117) and runs parity on UI PRs only. Jobs: backend, frontend,
  changes, parity, images, deploy. GitHub minutes ran out; the rest of the saving is in section 4.4.
- **Anneal precedents read** (`/anneal`): `web/src/focusStore.ts` + `components/FocusTimer.tsx` (pomodoro/timer/stopwatch, state
  in the browser, survives page changes via a shared store, header chip + card), `docs/STREAKS.md` + `components/Streaks.tsx`
  (streak rules, freezes), `deploy/backup.sh` + `crates/api/src/backup.rs` + `system.rs` (dump before deploy, daily cron, keep
  newest 30, system panel), `components/ShortcutHelp.tsx`, `components/Palette.tsx`, `components/WelcomeBack.tsx`,
  `components/StatsBar.tsx`, `components/Tips.tsx`.

## 1. Recommended sequence

The owner named Discovery, Author tools and Reliability as priorities, so they come first and are planned in most detail.

| # | Item | Size | Why here |
|---|---|---|---|
| 1 | 4.1 Backups with a restore check | M | Real data, currently unverified restore. Highest risk per hour spent. |
| 2 | 4.4 CI cost cuts | S | Unblocks everything else; deploys are stuck on minutes. |
| 3 | 3.1 Scheduled publishing, finish (calendar polish, time zone, failure alerts) | S | Mostly built; closes the gap. |
| 4 | 3.3 Draft preview links, finish (reviewer board, revoke UI, expiry reminder) | S | Built; the reviewer screen has no board (COVERAGE.md). |
| 5 | 2.1 Related posts from Discover vectors | M | Visible on every post; vectors already exist. |
| 6 | 2.2 What changed, diff view | M | Note list exists; add the real diff. |
| 7 | 2.3 Public changelog page | S | Reads `document_changes`; no new model. |
| 8 | 3.2 Post performance view | M | Data already collected; needs a screen and completion maths. |
| 9 | 4.2 Status and deploy page | M | Extends the existing status page with deploy history. |
| 10 | 5.x Reading wave (Continue reading, adaptive time, TTS, then synced highlights) | S, S, M, L | Sync last: it needs ADR-081. |
| 11 | 6.x Reach (OG, quote cards, Bluesky replies) | M each | After the site has readers. |
| 12 | 7.x Polish and the ideas list, section 8b groups | S–M | Opportunistic. |
| any | 10 UI/UX quick wins (empty states, skeletons, error pattern) | S | Cheap, touches every screen. |
| any | 10b performance, content, community, security ideas (image pipeline, redirects, passkeys, audit log first) | S–M | Pick per theme; redirects and audit log are the safest. |
| any | 11 Harper false-positive fix: spike, fallback, placeholders | S then M | Independent; the fallback ships in a day. |

### Prioritised top 10

1. **Backups with a restore check** (4.1): the one thing that cannot be recovered later.
2. **CI cost cuts** (4.4): unblocks every other item.
3. **Harper fallback, then placeholders** (11): stops false warnings in the editor you use daily; the fallback ships in a day.
4. **Related posts from vectors** (2.1): visible on every article.
5. **Post performance view** (3.2): the data is already collected.
6. **UI/UX base layer** (10.7 step 1): skeletons, recovery errors, Undo toasts, focus on route change.
7. **Redirect manager + audit log** (10b): protects links and records changes, both small.
8. **Continue reading + adaptive reading time** (5.1, 5.2): browser-only, no accounts.
9. **Status and deploy page** (4.2): builds on the backup and deploy records.
10. **Scheduled-publishing and draft-link finish** (3.1, 3.3): closes real gaps in what is built.

**Top 5 for the owner** (value over effort): (1) backups with a restore check, (2) CI cost cuts, (3) related posts from vectors,
(4) post performance view, (5) Continue reading plus adaptive reading time (both are browser-only, so no accounts needed).

---

## 2. Discovery (priority)

### 2.1 Related posts from Discover vectors — M
- **Goal.** The end of every article suggests the three or four posts that are about the same thing, not just tagged alike.
- **Behaviour.** A "Keep reading" row in `PostEndbar` with title, topic accent, read time and one-line reason ("shares 3 links",
  "same series", "close in meaning"). Falls back to tag overlap when a post has no embedding yet.
- **Precedent.** `/discover` and `infra/discover.rs`, `infra/embeddings_repo.rs` (migrations 0013, 0016, pgvector) and
  `document_links` (0014). Anneal has no equivalent; the reuse is internal. Read `infra/discover.rs` first, do not recall it.
- **Data.** None required. Optional cache table `related_posts(document_id, related_id, score, reason)` refreshed by the existing
  rerender/embedding job if per-request cosine search is too slow (measure first; the blog has tens of posts).
- **API.** `GET /api/content/{slug}/related` replacing the tag query inside `document_detail.rs`; response keeps `AdjacentDoc`
  plus `reason`.
- **Frontend.** `PostEndbar.tsx`; a "related" strip on the Post board if one is drawn, otherwise add to the board first.
- **Risks.** Stale vectors after edits (re-embed on publish is already the path). Embedding provider cost is the existing AI cap.
- **CI/prod.** Backend tests with a fake `AdjacencyRepository`; one integration check on vector ordering.
- **Depends on.** Nothing. **Accept.** A post with an embedding shows vector neighbours first; one without shows tag matches;
  never shows itself, a draft, a TIL or a page; unit test covers all four.

### 2.2 "What changed" diff on revised posts — M
- **Goal.** A reader can see exactly what changed since they last read, not just the author's one-line note.
- **Behaviour.** In the existing What-changed panel each dated note gets "Show changes": a side-by-side or inline word diff of
  the rendered text between that note's revision and the one before it. Paragraphs the reader has already highlighted that were
  edited get flagged.
- **Precedent.** `post/WhatChanged.tsx`, `ChangeNotes.tsx`, `lib/changes.ts`, `infra/changes.rs`. Revisions come from
  `document_revisions` (0006), which autosave fills and pruning trims, so a diff is only possible while the revision survives.
- **Data.** Add `document_changes.revision_id uuid references document_revisions (id) on delete set null` (additive). Pin
  revisions that a note points at so pruning keeps them (a `pinned` flag on `document_revisions`, additive).
- **API.** `GET /api/content/{slug}/changes/{id}/diff` returning paragraph-level hunks computed server-side (crate `similar`).
- **Frontend.** Diff view inside the What-changed panel; needs a small board addition to ReaderPlus first.
- **Risks.** Revisions pruned before the note was written: show "no diff kept" instead of failing. Large posts: cap hunks.
- **Depends on.** Nothing. **Accept.** Diff of a known two-revision fixture matches expected hunks; pruning never removes a
  pinned revision; a note without a revision shows no diff button.

### 2.3 Public changelog page — S
- **Goal.** One page listing every change note across the site, newest first, so returning readers see what moved.
- **Behaviour.** `/changelog`: grouped by day, each row = post title, note, link; filter by topic; RSS at `/changelog.xml`.
- **Precedent.** `app/newsletter` (archive page built from existing rows, ADR-077) and `feeds.rs`; same pattern, no new table.
- **Data.** None; reads `document_changes` joined to published documents. **API.** `GET /api/changes` (public, paginated).
- **Frontend.** New page; needs a board (Kit list row exists, so a short board is enough). Add to Feeds page.
- **Risks.** Notes on posts later unpublished must drop out (join on `status = 'published'`).
- **Depends on.** None. **Accept.** Unpublished post's notes absent; feed validates; pagination stable under inserts.

---

## 3. Author tools (priority)

### 3.1 Scheduled publishing with calendar — S (finish)
- **Exists.** Lifecycle Draft→Scheduled→Published (ADR on migration 0019), worker, calendar with best slots.
- **Gaps to close.** Show the schedule in the owner's time zone with an explicit zone label (store UTC, display zone from
  site settings); a missed-slot alert in Notifications if the worker was down at `scheduled_at` (publish late, flag it);
  drag a card to reschedule; "publish now" and "unschedule" in one click; confirm the newsletter send happens exactly once.
- **Data.** `site_settings` key for time zone (no migration if it is a settings row). **API.** Reuse save path.
- **Risks.** Double publish on worker restart: the existing `publish_due_scheduled` must be idempotent (add a test).
- **Accept.** Worker restart mid-run does not email twice; a post scheduled in the past publishes on next tick and is flagged.

### 3.2 Post performance view — M
- **Goal.** Per post: reads, completion, where readers came from, over time.
- **Behaviour.** In the Analytics board's post table, a row opens a panel: unique readers, read-through rate (share of views
  reaching 90%, matching `READ_PERCENT`), depth distribution (0/25/50/75/100), median read time vs estimate, referrer classes
  and hosts, sparkline of daily readers, subscribers gained within 24h.
- **Precedent.** `/admin/analytics`, `api/analytics.rs`, `infra/analytics_repo.rs`; data already stored (`page_views.depth`,
  `referrer_class`, `referrer_host`, migrations 0007 and 0021). Anneal `AnalyticsPage.tsx` for the per-item drilldown shape.
- **Data.** None to start. Possible index on `page_views (path, occurred_at)` once measured. Demo rows (`is_demo`) are
  excluded by default with a toggle.
- **API.** `GET /api/admin/analytics/posts/{slug}`. **Frontend.** A drilldown in `components/admin/analytics`; board needed
  (the Analytics board has the table, not the panel).
- **Risks/privacy.** Visitors are daily salted hashes; keep it that way, no per-visitor trails. Small counts: hide referrers
  below 3 visits so one reader is never identifiable.
- **Depends on.** None. **Accept.** Numbers on a seeded post equal hand-computed ones; demo rows excluded unless toggled.

### 3.3 Private draft preview links — S (finish)
- **Exists.** `review_links` + `review_comments` (0031), `/r/[token]`, expiry, revoke, optional commenting on a passage.
- **Gaps.** Reviewer-side screen has no board (COVERAGE.md); add one. Token entropy and constant-time compare audit; `noindex`
  and `Cache-Control: no-store` on `/r/*`; expiry reminder in Notifications; a "views" count per link; links die when the
  post is published or deleted (decide: keep for comments or not).
- **Risks.** Link leakage: tokens are bearer secrets, so rate-limit by token and never log them.
- **Accept.** Revoked/expired link returns the same 404 as an unknown token; response headers verified by a test.

---

## 4. Reliability (priority)

### 4.1 Automatic DB backups with a restore check — M
- **Goal.** Never lose the blog and prove it, not hope it.
- **Behaviour.** Nightly dump (cron on the VM, `scripts/backup.sh nightly`) kept 14 days plus 8 weekly; after each dump a
  **restore check** restores into a throwaway database, runs row-count sanity queries (documents, users, subscribers,
  `_sqlx_migrations` head matches the code) and records pass/fail. Offsite copy (object storage or a second host) after each dump.
  Notification row "backup took longer than usual / failed" (Notifications board already draws it, COVERAGE.md).
- **Precedent.** Anneal `deploy/backup.sh` (dump, keep newest 30), `crates/api/src/backup.rs` and `system.rs` (surfacing the
  last backup in the app). Read those before building; the restore check is new in both.
- **Data.** `backup_runs(id, kind, started_at, finished_at, bytes, ok, error, restore_checked_at, restore_ok)` — additive.
  Written by the host script via a small admin-only endpoint or read from a status file the API tails.
- **API.** `GET /api/admin/backups`; status line in Settings and on the status page (without sizes).
- **Frontend.** Settings > Site backup row; Notifications.
- **Risks.** Restore check must never touch the real database (separate compose service, random DB name, dropped after).
  Dumps contain subscriber emails: encrypt offsite copies (`age`) and keep the key off the VM.
- **CI/prod.** Runs on the VM, no GitHub minutes. Add a `just backup-check` for manual runs.
- **ADR-082 (proposed).** Where offsite copies live and who holds the key.
- **Accept.** A deliberately corrupted dump fails the check and raises a notification; a good one records `restore_ok`;
  restoring last night's dump on a clean machine brings up the site (documented drill, done once and dated in DEPLOY.md).

### 4.2 Status and deploy page — M
- **Goal.** One public page that says "up, here is what is deployed, here is what happened lately".
- **Behaviour.** Extends `/status` with: current version (git sha, build time), last deploy and outcome, uptime over 30/90 days,
  incident list (written by the owner, or automatic when the health probe fails twice), API/db latency (exists as `db_ms`).
- **Precedent.** `api/status.rs`, `infra/site_status.rs`, `StatusCentre.tsx`, `api/health.rs`; anneal `system.rs`.
- **Data.** `uptime_probes(at, ok, latency_ms)` pruned to 90 days; `deploys(sha, started_at, finished_at, ok, rolled_back)`
  written by `deploy.sh` through the same admin endpoint as backups; `incidents(id, started_at, ended_at, title, body)`.
- **Probe.** A background task inside the API cannot see the API being down; probe from outside (cron on the VM curling the
  public URL, or a free external monitor) and post results back. Decide which; recommend the cron, no new vendor.
- **Risks.** Do not leak internals (hostnames, versions of dependencies). Public page shows only sha, times, outcome.
- **Accept.** Stopping the API for a minute produces a probe failure and an incident draft; a rolled-back deploy shows as such.

### 4.3 Rollback and deploy safety — S
- `deploy.sh` already rolls back itself. Add: record the previous image tag, a `just rollback` command, and a post-deploy smoke
  (home, one post, `/api/healthz`) that fails the deploy job rather than only starting containers.

### 4.4 CI cost cuts via path filters — S
- **Goal.** Stop burning minutes on jobs a change cannot affect.
- **Plan.** Already done: skip `**.md`; parity on UI PRs only. Add: `changes` job outputs for `backend/**`, `frontend/**`,
  `docs/redesign/**`, `deploy/**`; backend job only when backend or migrations changed; frontend and parity only when
  `frontend/**` or boards changed; images only on master; cargo cache keyed on `Cargo.lock`; skip `cargo audit` except
  weekly (schedule) and when `Cargo.lock` changed; `concurrency` cancel-in-progress on PRs (set). Keep one job that always
  runs and is the only required check so skipped jobs never block a merge.
- **Also.** `just ci-local` mirrors the checks so most failures are found before pushing. A manual `deploy-manual` path exists
  already (#117 era) for when minutes run out.
- **Risks.** A filter that is too narrow ships an unchecked change (backend change that breaks the frontend types): treat
  `backend/src/api/**` as frontend-relevant.
- **Accept.** Docs-only PR: 0 jobs. Frontend-only PR: no Rust job. Backend-only: no parity. Measure minutes before and after
  over a week.

---

## 5. Reading (list item 1)

Common blocker: **ADR-081 (proposed), reader identity.** Options: (a) newsletter subscriber magic link, no password, a
`reader_sessions` cookie separate from the admin JWT; (b) anonymous device key the reader can export; (c) stay browser-only.
Recommend (a) for sync, and ship everything in 5.1–5.3 browser-only first so none of it waits on the decision.

### 5.1 Continue reading on Home — S
Browser-only. `readHistory.ts` already knows progress and the header uses "continue reading". Add a Home row ("Pick up where
you left off": last unfinished post, % read, time left) drawn from the Main board's existing strip if present, otherwise add to
the board first. No server work. **Accept.** Finishing a post (≥90%) removes it; a deleted post never appears.

### 5.2 Adaptive reading time — S
Browser-only. Measure the reader's own pace from beacon data already kept in `readHistory` (words per minute from time to reach
a depth), show "~7 min for you" next to the stock estimate once there are 3 reads. **Risks.** Tab left open inflates time: drop
sessions with long idle gaps. **Accept.** Unit-tested pace calculation with idle gaps; falls back to stock estimate.

### 5.3 Text-to-speech — M
Browser-only first (`speechSynthesis`), a player in the reading tools (ReadingTools): play/pause, speed, highlight current
paragraph, skips code blocks and says "code block omitted". Voices vary by device; no server cost. Later option: pre-rendered
audio per post (storage + provider cost + RSS enclosure for a podcast feed) — separate decision, not planned here.
**Accept.** Skips `pre`/`code`/footnote refs; survives navigation; works on iOS (user-gesture start).

### 5.4 Highlights and private notes synced to the account — L
Depends on ADR-081. **Data.** `reader_highlights(reader_id, document_id, anchor jsonb, colour, note, created_at, updated_at)`
— the same shape `lib/highlights.ts` already stores (block index, quote, offset). **API.** `GET/PUT/DELETE /api/me/highlights`,
last-write-wins by `updated_at`, merge on first sign-in (never delete local data before the server confirms). **Frontend.**
Sign-in prompt in the Highlights panel, "synced" badge. **Privacy.** Private by default, exportable (Markdown export exists) and
deletable; notes are never public or read by the owner; mention in the privacy copy. Saved posts and read progress ride the
same endpoint later. **Risks.** Anchors drift after edits: keep quote-based re-find (exists). **Accept.** Two browsers see the
same highlights; offline edits merge; a post edited under a highlight degrades to quote match, never loses the note.

---

## 6. Reach (list item 5)

### 6.1 Per-post OG images — M
`app/social/[slug]` already renders card art; wire it into `generateMetadata` as `og:image`/`twitter:image` for posts, series,
topics and the home page, with the topic accent. Cache by `content_sha` so the image changes only when the post does (the
`seed_content_sha` column exists, 0039). **Risks.** Font loading in the image route; edge/runtime limits. **Accept.** Every
public route has a 1200x630 image; link validators (Bluesky, Slack, LinkedIn) fetch it; cached.

### 6.2 Share-a-quote cards — S
ReaderPlus draws "share quote". Generate a quote card from a selection through the same renderer (`socialCard.ts`) with the
post title, topic accent and permalink with a text fragment. **Accept.** Download PNG and copy link; long quotes truncate with
an ellipsis at a word boundary.

### 6.3 Webmentions and Bluesky replies instead of native comments — M
Native comments are already paused (`NATIVE_COMMENTS_ON` in `PostPage.tsx`), and a GitHub Discussions option is open.
Proposed: show replies from Bluesky posts that link to the article (public search API by URL) and incoming webmentions
(receive endpoint, verify source links to target, store, moderate). **Data.** `mentions(id, document_id, source_url, author,
excerpt, kind, verified_at, hidden)`. **Risks.** Spam and abuse: verify, rate-limit, owner moderation queue (reuse the old
comments admin shell, restyled), no remote HTML rendered. **ADR-083 (proposed)** records "replace native comments with
mentions" and what happens to the `comments` table (keep, stop writing). **Accept.** A real Bluesky reply shows on a test
post; a forged webmention is rejected; hidden mentions never render.

---

## 7. Polish (list item 6) and anneal-style additions

- **Jump-to-heading command — S.** ⌘K palette gains a "Headings on this page" group on posts, from the outline
  (`lib/postOutline.ts`). Precedent: anneal `Palette.tsx`. Accept: Enter scrolls and focuses the heading, no layout jump.
- **Per-page keyboard help — S.** `?` opens help listing only this page's keys plus global ones (`lib/shortcuts.ts` exists;
  anneal `ShortcutHelp.tsx`). Accept: each route registers its shortcuts, test that no two collide.
- **Offline reading for saved posts — M.** `sw.js` caches pages visited; add "Save offline" on the bookmark that pre-fetches the
  rendered HTML and images, and a Saved list that works with no network. Cap the cache (say 30 posts), version it, and show a
  size/clear control in comfort settings. Risks: stale content after an edit (revalidate on reconnect).
- **Date/time and pomodoro, like anneal.** Built in the thread "Header: anneal's clock and focus timer" (commit d6b6d2c, `lib/focusTimer.ts`, which ports anneal's
  `focusStore.ts`); two leftovers (tab-title time, custom accent colour) are planned in 10.8. Precedent for whoever owns it: anneal `focusStore.ts` (shared store, state in
  the browser only, only chosen lengths persisted) and `FocusTimer.tsx`. Keep time-based motion (rAF with real timestamps).
- **Runner follow-ups (ADR-080, `docs/RUNNABLE-CODE.md`) — S each.** Reader-editable code before re-run (not built), a
  socket-proxy in front of the Docker socket, per-IP run quotas, a Rust playground-style "copy as gist" link, and a nightly
  pull of the runtime images so runs never wait on a download. Off until the owner sets `COMPOSE_PROFILES=runner`.

## 8. What else (further ideas, grouped, one line of value each)

**Reading.** *Series progress* — a bar and "part 3 of 7, ~40 min left" on every series card and in the header (read history
already exists); *reading streaks* — anneal's `STREAKS.md` rules ported gently (no freezes at first) so a daily reader sees a
streak, browser-only; *highlight resurfacing* — a weekly "your highlights" digest to the reader's own email once identity exists
(spaced repetition, the anneal `SPACED_REPETITION.md` idea).

**Discovery.** *Search analytics* — what readers search and fail to find, feeding the suggestions table (0041) and the content
backlog; *"start here" paths* — owner-curated reading orders per topic (Topic board has start-here, 0029); *RSS-to-email
digest* — weekly digest of new posts and changelog entries instead of one email per post, chosen per subscriber.

**Authoring.** *Link checker* — nightly crawl of outbound links, report rot in Author tools (a content-health table exists,
0032); *publish checklist* — blocks publish until alt text, summary, topic and OG image exist; *draft stats* — words, reading
time, headings outline, broken wikilinks live in the editor; *whole-site export/import* — one zip of Markdown, media and
settings so the owner can leave or migrate (an import API exists, `api/import.rs`); *API tokens* — scoped tokens for scripts
and a CLI `genuine publish file.md` (new `api_tokens` table, hashed, last-used, revocable).

**Reliability and ops.** *Error tracking* — capture API 5xx and frontend errors into an admin list with dedup (no vendor);
*dependency freshness* — monthly report of outdated crates/packages and `cargo audit` result in Notifications; *performance
budget* — CI check on bundle size and Lighthouse for Home and Post, run only on UI changes (ties to 4.4).

**Reach.** *Newsletter polish* — preview-as-email and test send per post, per-subscriber topic digests (topics exist, 0026);
*sitemap/RSS health* — validate on deploy; *share links with UTM-free referrer tags* so 3.2 can tell Bluesky from Mastodon.

**Accessibility and i18n.** *Accessibility mode* — one switch: larger type, dyslexia-friendly font option, reduced motion
(comfort settings already hold motion toggles), high contrast, visible focus; audit with axe in CI on Home and Post;
*i18n* — only worth it if posts are translated: per-document `lang`, `hreflang`, a language switch on translated posts, UI
strings extracted. Recommend deferring until there is a second language to write in.

## 8b. The four idea groups the owner picked

**Onboarding and sharing — M.** *Start-here path:* a first-visit card on Home ("new here? read these 4 in order") driven by
the existing topic start-here data (migration 0029) plus a site-level path in settings; dismissible, remembered in the browser.
*Shareable reading lists:* a reader builds a list from saved posts and shares a link `/list/{token}` (read-only, no account; the
list is encoded in the URL for small lists, or a `reading_lists` row with a random token once ADR-081 gives identity). Anneal
precedent: `WelcomeBack.tsx`, `Tips.tsx`. Accept: a list link opens on a clean browser; unpublished posts drop out silently.

**Editor depth — M.** *Outline view:* a left-panel tab listing headings with drag-to-reorder sections (reuses
`lib/editor/outline.ts`). *Word goals:* a per-post target in the Document tab, a thin progress bar in the format strip, and a
session counter (words written today); stored in `metadata.goal`. *Dead-link checker:* on demand and nightly, request every
outbound URL (HEAD then GET fallback, 10 s timeout, max 5 parallel, per-host delay, respect `robots`), store status in the
content-health table (0032), show broken ones in the editor checks list (`lib/editor/checks.ts`) and Notifications.
Risks: SSRF (block private IP ranges and redirects to them), being slow-banned (cache results 24 h). Accept: a 404 and a
timeout are reported distinctly; a link to `127.0.0.1` is refused and never fetched.

**Quality gates — M.** *Lighthouse / performance budget:* CI job on UI changes only (Home, one Post, Writing) failing on LCP,
CLS, JS bytes above a budget kept in `frontend/perf-budget.json`; run weekly on master as well. *Visual regression
screenshots:* extend the parity harness (`frontend/parity`, which already drives Playwright) to store screenshots per board at
1440/820/390 in both themes and diff with a pixel threshold; artefacts uploaded only on failure. Both run only when
`frontend/**` or boards change (4.4) so they cost no minutes on backend work. Accept: an intentional 2px change fails the
screenshot job and an updated baseline commit passes it.

**Operations — S–M.** *Dependency update routine:* Dependabot or a monthly scheduled workflow opens one grouped PR for
Cargo and npm patch/minor updates, runs the normal checks, and merges when green; majors come as separate PRs. `cargo audit`
exceptions (`backend/.cargo/audit.toml`) are reviewed monthly with the reason kept. *Error tracking:* a small
`error_events(fingerprint, first_seen, last_seen, count, sample jsonb)` table fed by the API's panic/5xx handler and a
`POST /api/errors` beacon from the frontend (rate-limited, 8 KB cap, no cookies or IPs stored); an admin list groups by
fingerprint, with a Notifications row for a new fingerprint. No third-party vendor. Accept: a thrown render error appears once
with a count after three repeats; PII (query strings, emails) is stripped before storage.

## 10. UI/UX improvements (plan only; every screen change gets a board first)

Rule for each row: read the named anneal file first (`/anneal/web/src/...`), port the pattern into the kit, never the old
styles. "Today" is what master has now (checked by search, not by memory); "none" means nothing found. Size S/M/L.

### 10.1 Reader
| Item | Today | Anneal precedent | Size |
|---|---|---|---|
| Selection toolbar (highlight, note, quote card, copy link to passage, define) | highlight + note exist (`post/Highlighter.tsx`); no single toolbar with the other actions | `Tips.tsx` for tone; toolbar to be drawn | M |
| Section-progress contents rail (each heading shows how far you are through it) | contents rail exists (`PostContents.tsx`, `lib/postOutline.ts`, `scrollProgress.ts`); per-section fill not confirmed | `useReadingPosition.ts` (this repo) | S |
| Reading width / size / spacing controls | width segment exists (`WidthSeg.tsx`, `useReadingPrefs.ts`); add size and line-height, remembered per device | `settings.ts`, `uiprefs.ts` | S |
| Image lightbox | exists (`DocInteractive.tsx`); audit keyboard, pinch-zoom, caption, swipe between images | `useDialog.ts` (focus trap) | S |
| Footnote and wikilink hovercards | exist (`post/LinkPreview.tsx`); make them tap-friendly on touch and dismissible with Esc | n/a | S |
| Series up-next bar | series rail exists (`series/SeriesRail.tsx`); add a bar at the end and a slim sticky one on mobile with "next: part 4, 6 min" | `PlanView.tsx` | S |
| Swipe between series parts on mobile | none | none; edge-swipe with a visible hint and a motion-reduced fallback | S |

### 10.2 Navigation
| Item | Today | Anneal precedent | Size |
|---|---|---|---|
| Breadcrumbs (topic > series > post; book > page) | none | `PageHero.tsx` for the header slot | S |
| Scroll memory (back returns to where you were, lists and posts) | none (no scroll restoration code found); Next restores some, not inside custom scroll roots (`scrollRoot.ts`) | to read | M |
| Recents in ⌘K, plus actions ("new post", "run backup check") | palette exists (`search/SearchPalette.tsx`, typeahead); no recents or actions | `Palette.tsx` | M |
| Jump to heading in ⌘K | none | `Palette.tsx` | S |
| Per-page shortcut help (`?`) | `lib/shortcuts.ts` + `KeyboardShortcuts.tsx` exist; make help page-aware | `ShortcutHelp.tsx` | S |
| Focus management on route change | none found; move focus to the page `h1` and announce the title in a live region | `useDialog.ts` | S |
| Skip link, landmark roles | to audit | to read | S |

### 10.3 Editor
| Item | Today | Anneal precedent | Size |
|---|---|---|---|
| Slash menu with previews (a tiny live preview of the block beside each entry) | slash menu exists (`extensions/suggestions.ts`, `blockCommands.ts`); no previews | `kit.tsx` | M |
| Outline view with drag reorder of sections | outline logic exists (`lib/editor/outline.ts`); drag exists in `Canvas.tsx`/`PanelGrip.tsx` for other things | to read | M |
| Zen mode with word goal | zen exists for readers (`ZenMode.tsx`, `lib/zen.ts`); editor goal not built (see 8b) | `FocusTimer.tsx` | M |
| Autosave status that says what happened ("saved 12:04, revision 14") | save state machine exists (`lib/editor/saveState.ts`); wording is terse | `ConnectionBanner.tsx` | S |
| Undo timeline (revisions as a scrubbable list with diffs) | revisions exist (migration 0006), `ReaderNotes`/versions UI partial; the diff comes from plan 2.2 | `RecallCurve.tsx` for the timeline idea | M |
| Paste-image upload (paste or drop, uploads to media, inserts figure with alt prompt) | markdown paste exists (`extensions/markdownPaste.ts`); image paste not confirmed | none | M |

### 10.4 Admin
| Item | Today | Anneal precedent | Size |
|---|---|---|---|
| "Today" card on the dashboard (what to do now: scheduled today, drafts stale, comments to review, backup status, one writing suggestion) | Home/Library counters exist; no consolidated card | `WelcomeBack.tsx`, `StatsBar.tsx`, `PlanView.tsx` | M |
| Bulk actions with undo | bulk selection exists (`LibraryTable.tsx`, `LibraryBoard.tsx`); no undo | `toasts.tsx` | S |
| Saved filters (named Library views) | none | `PlanSwitcher.tsx` for switching | S |
| Onboarding checklist | none | `Tips.tsx` | S |

### 10.5 Everywhere
| Item | Today | Anneal precedent | Size |
|---|---|---|---|
| Layout-matched skeletons (same box sizes as the real content, so nothing jumps) | no `loading.tsx` anywhere; `k-shim` shimmer exists in the kit; several screens print "Loading…" | `Skeleton.tsx` | M |
| Recovery error pages (what happened, retry, go home, report) | `error.tsx`, `not-found`, `forbidden`, `slow-down`, `gone` exist; the in-page API-down pattern is partial | `ErrorScreen.tsx`, `ConnectionBanner.tsx` | S |
| Toasts with Undo | `lib/toast.ts` exists; Undo action only on some paths | `toasts.tsx` | S |
| Press motion | ported (#72) | `lib/effects` in anneal | done |

### 10.6 Further ideas from reading the code
- **Onboarding tour** — a 5-step first-run tour for the admin (library, editor, publish, calendar, settings) that points at
  real elements, skippable and restartable from Help. M. *Anneal:* `Tips.tsx`, `WelcomeBack.tsx`.
- **Command-palette actions** — verbs as well as places: new post, schedule, copy link, toggle theme, run backup check, open
  status. Each action is registered next to the feature that owns it. M. *Anneal:* `Palette.tsx`.
- **Empty-state illustrations** — one small line illustration per empty state, drawn in the kit's strokes with the accent
  colour; each has a single action. S. *Anneal:* `mock.tsx`, `ui.tsx`.
- **Density modes** — compact, comfortable and roomy for admin tables and lists, set once in comfort settings. S.
  *Anneal:* `uiprefs.ts`.
- **Better tables** — sticky header, column chooser, keyboard row navigation, sortable with a visible sort state, inline
  row actions on focus (not only hover), numeric columns right-aligned with tabular figures. M.
- **Better forms** — inline validation as you type with messages tied via `aria-describedby`, unsaved-changes guard, one
  `Field` component for label/hint/error, no native selects or date pickers (the custom controls exist). M.
- **Data-viz polish** — consistent colour tokens per series, direct labels instead of legends, accessible tables behind each
  chart, sparkline everywhere a number appears, reduced-motion safe transitions (use the `dataviz` approach: one palette,
  light/dark validated). M.
- **Microcopy audit** — one pass through every string: sentence case, verbs on buttons, no "Oops", no jargon, errors say what
  to do next; keep a short voice guide in `docs/`. S.
- **Print stylesheet** — post and series print rules exist (`_post.scss`, `_series.scss`); extend to wiki pages, TIL and the
  changelog, show URLs for links in print, and avoid page breaks inside code and figures. S.
- **Dark / light / auto transitions** — when the theme or mode changes, cross-fade the page with one transition on colour
  variables (respecting reduced motion), no flash on load (boot script exists, `ThemeBootScript.tsx`), and follow the system
  setting live in auto mode. S.
- **Scroll-linked polish with restraint** — header shadow only after scroll, sticky contents that never covers the heading
  you jumped to (`scroll-margin-top`). S.
- **Touch ergonomics** — 44 px targets, bottom-reachable primary actions on phones, long-press for hovercards. S.
- **Offline and slow-network states** — a quiet banner (exists for connection) plus stale-while-revalidate for lists. S.

### 10.7 Order
1. Skeletons, recovery errors, toasts with Undo, focus on route change (touch every screen; small each).
2. Breadcrumbs, scroll memory, recents and actions in ⌘K, per-page shortcut help.
3. Reader: size and spacing controls, up-next bar, selection toolbar, swipe between parts.
4. Editor: autosave wording, outline, slash previews, paste-image upload, undo timeline, goals.
5. Admin: Today card, saved filters, bulk undo, onboarding checklist and tour.
6. Polish: density, tables, forms, data-viz, microcopy, print, theme transitions.
Accessibility checks (axe in CI on Home and Post) ride with step 1 so later steps cannot regress them.

### 10.8 Added at the owner's request (all planned, none built)
These extend 10.6; sizes and precedents as there.
- **First-run tour, command-palette actions, empty-state artwork, density modes, better tables and forms, print stylesheet,
  microcopy audit, dark/light/auto transitions, focus on route change** — all in 10.6 above; they are part of the plan, not
  optional extras.
- **Time in the tab title while the focus timer runs — S.** The header clock and focus timer shipped (`lib/focusTimer.ts`,
  anneal's `focusStore.ts`); this one was left out. While a phase runs the title reads `18:42 · Focus — <page title>`, and
  returns to the normal title when it stops or finishes. Rules: update once per second only while running (not in a hidden-tab
  throttle storm: use the timer's clock-based remaining time, not a counter), restore the title the page set (including
  after route changes: keep the page title as the source and prefix it), respect the "tab title" thread's default
  ("Genuine's blog"), and add a chime-on-finish tie-in. Accept: switching routes mid-timer keeps the prefix; finishing
  restores the exact title; a unit test covers prefix/restore with a mocked clock.
- **Custom-colour accent — S.** The accent presets are anneal's nine; add a "Custom" swatch with a colour field (the site
  already has `ColorField.tsx` and `lib/colorField.ts`, with contrast helpers in `lib/contrast.ts`). The accent tints are
  derived from one rule (`--acc-bg`, `--sel`), so a custom colour needs only the base value. Guard: refuse or auto-adjust a
  colour that fails contrast against both themes' backgrounds (show the ratio), store in the browser like the presets, and
  never let it override the per-topic fixed-hex accents. Accept: any hex gives readable text on the accent in dark and
  light; tints stay in step with presets.

## 10b. Another round of ideas beyond everything above

### Performance
- **View transitions between pages — S–M.** Use the browser's View Transitions API with a short cross-fade and a shared
  element for the post title/card (progressive: no transition where unsupported, none under reduced motion). Risk: interacts
  with scroll memory (10.2), so ship after it.
- **Prefetching — S.** Prefetch the next series part and the top related post (2.1) when the reader passes 70% of the
  article, on fast connections only (`navigator.connection` saveData/effectiveType check); hover-prefetch on desktop.
- **Image pipeline with AVIF/WebP — M.** Media uploads get responsive variants (480/960/1600 px) in AVIF and WebP at upload
  time (worker, content-addressed names so they cache forever), `srcset`/`sizes` and `width`/`height` in rendered HTML to
  stop layout shift, blur-up placeholders from a 16 px thumbnail, lazy loading below the fold. Storage is behind
  `StorageBackend` already. Risk: CPU spike on upload (queue it); keep the original. Accept: Lighthouse CLS 0 on image posts.
- **Font loading — S.** Self-hosted fonts already live in `public/fonts`; add `font-display: swap`, preload only the two
  faces used above the fold, subset to Latin plus used glyphs, and size-adjust fallbacks so text does not jump.
- **Budget watch — S.** Tie these to the performance budget job in 8b so each win is held.

### Privacy and analytics
- **Privacy-friendly analytics sharing — M.** A public, read-only "open stats" page (opt-in per metric) showing total reads,
  top posts and referrers by class with the same small-count suppression as 3.2; plus a shareable monthly snapshot link.
  Precedent: Plausible/Fathom public dashboards. Daily salted visitor hashes stay; no cookies. Accept: hidden metrics are
  absent from the API response, not just the UI.

### Content
- **Tag taxonomy cleanup — M.** An admin screen listing tags with counts, near-duplicates (case, plural, hyphen: `rust` vs
  `Rust` vs `rustlang`), merge/rename/delete with a preview of affected posts, and an alias table so old tag URLs redirect.
  Data: `tag_aliases(alias, tag)` additive; renames rewrite `metadata.tags` in one transaction. Accept: merging updates every
  post, feed and tag page, and the old URL redirects.
- **Canonical and redirect manager — M.** When a slug changes today the old URL should keep working: a `redirects(from_path,
  to_path, kind, created_at)` table written automatically on slug change, plus a manual editor in Settings, 301s served at the
  edge of the frontend (and listed in `sitemap`), loop detection, a `canonical` field per post for cross-posted articles.
  Accept: renaming a post keeps old links alive and Discover/search show the new slug only.
- **Content calendar — S.** The publishing calendar exists; add an ideas lane (unscheduled idea cards with a topic and a
  target date), a cadence indicator ("last post 9 days ago, usual rhythm 7"), and drag from idea to a scheduled draft.
- **Series templates — S.** "New series from template": pre-made part outlines (tutorial in 5 parts, deep-dive in 3, project
  log) that create the series, the draft parts with headings and placeholders, and the part labels (0030). Accept: creating
  one produces correctly ordered drafts and nothing is published.

### Community
- **Guestbook — S–M.** A short public note wall on a page of its own ("say hello"), moderated before showing, with
  honeypot + rate limit + optional email (never shown). Fits the personal-site feel; reuses the comment moderation queue.
  Decide against it if mentions (6.3) already give enough interaction.
- **Reactions — S.** Likes exist (`post/Like.tsx`, migration 0008). Add a small fixed set of reactions (e.g. useful, clear,
  made me think) counted per post with one reaction per visitor hash per post; shown on the post and in 3.2.
  Privacy: counts only, no list of who.

### Security
- **Passkeys and 2FA for the admin — M.** WebAuthn passkeys as the primary login (the `webauthn-rs` crate), TOTP as fallback,
  recovery codes shown once, a "trusted devices" list with revoke. Today auth is a stateless JWT with login-guard rate
  limiting (`infra/login_guard.rs`). Risk: lockout, so recovery codes and the existing `just prod-reset-password` stay.
  **ADR needed** (a session table may be wanted for revocation; the app is deliberately stateless today).
- **Audit log — S–M.** Append-only `audit_events(at, actor, action, target, detail jsonb, ip_hash)` for logins, publishes,
  deletes, setting changes, token creation, backup restores; admin list with filters; the UX audit already keeps a note log,
  so reuse its shape. Accept: every destructive admin action writes one row; rows cannot be edited through the API.
- **Rate-limit dashboard — S.** `infra/ratelimit.rs` blocks silently (and trusts `X-Forwarded-For` unconditionally, noted in
  ROADMAP §13); count blocks by route and reason, show the top offenders (hashed), and a "currently blocked" list with release.
  Fix the header trust at the same time: only trust the proxy's header when the request came from the Caddy address.
- **Security headers and CSP report-only — S.** A strict CSP in report-only first with a `/api/csp-report` sink feeding the
  error list (8b), then enforced; `Referrer-Policy`, `Permissions-Policy`, HSTS already via Caddy (verify).

## 10c. A further UI/UX round

Same rules as 10: a board first, anneal file read first, reduced-motion and keyboard parity for every item.

### Motion and feel
- **Page-load choreography — S.** A short staggered reveal (40-60 ms steps, max ~400 ms total, transform+opacity only) for
  Home cards, Library rows and post header parts; skipped on repeat visits within a session and under reduced motion. The
  motion layer (#72, `docs/redesign/MOTION.md`) is the home for it; time-based, not frame-counted (60/120/144 Hz rule).
- **Skeleton-to-content morph — S.** The skeleton (10.5) fades into the real content with the same box, so there is no jump:
  keep skeleton dimensions equal to the final layout and cross-fade 150 ms. Depends on layout-matched skeletons.
- **Scroll-linked effects, sparingly — S.** Only: header shadow after scroll, progress bar, parallax-free contents highlight.
  A written rule in `MOTION.md`: no effect may move text or delay reading; each one has an off switch in comfort settings.
- **Haptics-like sound option — S.** Off by default; a very quiet tick on toggle, save and timer end (the timer chime
  exists in anneal: `chime` in `focusStore.ts`). Web Audio only after a user gesture, one volume setting, never on
  scroll. Accept: no sound plays until enabled, and none when the tab is hidden.

### Tooltips, tables, selection
- **Smart tooltips with shortcuts — S.** One `Tip` component shows the label and its shortcut (read from `lib/shortcuts.ts`,
  so it cannot drift), delay 400 ms, instant on keyboard focus, hides on scroll, never covers the control. Replaces ad-hoc
  `title=` attributes. Accept: every icon-only button has one.
- **Inline editing in admin tables — M.** Click (or Enter) on title, slug, topic, tags or schedule cell edits in place;
  Esc cancels, Enter saves, a failed save restores the value with a toast. Uses the existing save path per field; no
  new endpoint if `PATCH` metadata exists (to confirm). Accept: editing a title updates the row without a reload and is
  one undoable action (toast Undo, 10.5).
- **Multi-select with shift-click — S.** Range select in Library with shift-click, ctrl/cmd toggle, `Shift+Arrow` extend, a
  sticky bar showing the count and bulk actions with Undo (extends the existing bulk selection in `LibraryTable.tsx`).
- **Drag-and-drop with a keyboard alternative — M.** Wherever drag exists (outline reorder, series parts, navigation
  settings, wiki chapters, calendar cards): pick up with Space, move with arrows, drop with Space, Esc cancels, with live-region
  announcements ("moved to position 3 of 7"). One shared hook so every list behaves the same; the keyboard path is the
  definition of done, the mouse path is the add-on.
- **Split view / compare for revisions — M.** Revisions list on the left, two-pane diff on the right (before/after or inline
  toggle), restore a revision or copy a hunk. Shares the diff engine from 2.2. Accept: comparing any two revisions works,
  restoring creates a new revision rather than overwriting history.

### Reading modes and sync
- **Ambient reading mode — S.** A mode (distinct from Zen, which hides everything) that dims the chrome to 30% and fades it
  further while scrolling down, restoring on scroll up or hover; toggled from the reading tools and remembered. Accept: text
  contrast is unchanged and the mode is off under high-contrast.
- **Reading-position sync across devices — M.** "Continue on your phone": position per document stored server-side for
  signed-in readers (needs ADR-081), written at most every 10 s and on leave; falls back to the browser-only position.
  Data: `reader_positions(reader_id, document_id, percent, block_index, updated_at)`. Privacy: private, deletable, off by
  default until a reader signs in.
- **Picture-in-picture timer — M.** The focus timer as a small floating pill that stays visible when the tab is hidden,
  using the Document Picture-in-Picture API where available and falling back to the in-page pill and the tab-title time
  (10.8). Accept: continues counting in the background and the pill matches the theme and accent.
- **Quick capture (floating note) — M.** A hotkey (e.g. `N`) opens a small floating box anywhere in admin or while reading
  to jot a thought; admin captures become draft ideas on the content calendar (10b), a reader's capture becomes a private note
  on the page (browser-only until ADR-081). Accept: capture works offline and survives a reload.

### Personalisation and navigation state
- **Customisable home sections — M.** The owner chooses which Home sections show and in what order (continue reading,
  latest, series, topics, TIL, graph teaser, newsletter), stored in `site_settings`; readers can collapse sections (browser).
  Accept: removing a section leaves no empty gap and the order matches the settings page's preview.
- **Pinned posts — S.** The owner pins up to three posts; they lead Home and the Writing page with a pin mark. Data:
  `documents.pinned_at timestamptz` (additive) or a settings list. Accept: unpublishing a pinned post removes it from pins.
- **Sticky filters in the URL — S.** Writing, Library, Search, Graph and Calendar filters live in the query string (shareable,
  survive reload and back), with a "clear filters" chip; a small helper `useUrlState` shared by all. Accept: copying the URL
  reproduces the view, and invalid params are ignored, not errors.

### Accessibility and language
- **High-contrast and dyslexia-friendly font option — S.** Two toggles in comfort settings: a high-contrast theme overlay
  (AAA text, 3 px focus rings, no translucency) and a readable-font option (a dyslexia-friendly typeface such as
  Atkinson Hyperlegible or OpenDyslexic, self-hosted, with wider letter and word spacing). Applies to reading and admin;
  verified with the contrast helper (`lib/contrast.ts`). Accept: every theme passes AAA text contrast in high-contrast mode.
- **RTL support — M.** Use CSS logical properties (`margin-inline`, `inset-inline`, `text-align: start`) in the SCSS, set
  `dir` per document from its `lang` (needs the per-document `lang` field from 8 "i18n"), mirror icons that imply direction
  (arrows, chevrons, progress), and keep code blocks and graphs LTR. Convert in passes as files are touched; add a lint rule
  against physical `left/right` in new SCSS. Defer the full pass until there is a second language to write in.

## 10d. Blogger features for the reader and editor (owner picked 2026-12-13; planned, none built)

Status 2026-12-19: code diff markers shipped as CP0 of code projects (10e); the other eight are unbuilt.

From the audit in the project files (`proposals/blogger-features-shortlist.md`). The owner left "Listen to your draft"
out on purpose; do not add it. Every item that adds a screen or control gets a board first. Sizes are estimates: S about a day, M 2 to 4 days.
The multi-file code viewer is planned in 10e and the external references section has its own thread; neither is repeated here.

- **Reader corrections that land in the editor — M.** In the selection toolbar a reader chooses "Suggest a fix", types the
  correction, no account. The owner gets a bell row and an anchored item in the editor's Checks tab with Apply (replaces the
  passage, then offers a what-changed note), Dismiss and an optional thank-you. *Reuses:* the reviewer thread
  (`/r/[token]`, `ReviewDraft`), `post/highlightDom.ts` anchoring, Notifications, the guestbook's rate limits and honeypot.
  *New:* one additive table, one public rate-limited POST, fuzzy re-anchoring when the text has since changed. Reports are
  never public. Board: small additions to ReaderPlus (the toolbar) and Editor (Checks). **Build first.**
- **Markdown twin of every post — S.** `/writing/<slug>.md`, a "Copy as Markdown" row in the companion panel,
  `rel="alternate" type="text/markdown"` and `/llms.txt`. Unpublished posts never appear. Board: one row in the companion
  panel. Ships with the item above.
- **Notes to self and TODO markers — M.** An inline "note to self" mark and a block-level TODO, shown only in the editor,
  stripped by the renderer, counted in the Outline and Checks, and listed as "Must fix" in the publish dialog while any is
  open. Changes the WASM codec and `DOCUMENT-GRAMMAR.md`; run the codec benchmark. Board: EditorParts.
- **Code diff and annotation markers — M.** Inserted and deleted line markers (`ins=` / `del=` or a `// [!code ++]` form),
  numbered callouts that point at a line, a wrap toggle, and "show all N lines" for long blocks. Today the fence only takes
  `{3-6}`. Touches `crates/render` (`highlight.rs`, `html.rs`), the Block tab and the `cb-*` styles; built as CP0 in 10e, because the
  multi-file viewer uses the same markup. Board: Kit code-block slice.
- **Where readers stop, in the outline — M.** Analytics keeps scroll depth in quarters per post. Record the deepest heading
  reached (additive column, daily-salted visitors, no trails) and show it as bars beside each heading in the editor Outline and
  a Checks line ("41% of readers reach Tagged pointers"). Demo rows stay excluded. Board: Outline bars on Editor.
- **Snippet library — M.** "Save as snippet" on selected blocks; a "Yours" group in the Insert and slash menus; managed in
  Library. One additive table. Board: Insert menu group.
- **Site-wide find and replace with preview — M.** A Library action: find across all posts, preview each hit, apply the chosen
  ones. Each changed post gets a revision first, so History can undo it. Pairs with content health ("tokio 1.38 in 2 posts").
  Board: ContentTools.
- **Link cards and click-to-load embeds — M.** The grammar reserves Bookmark, Embed and Video blocks; none is built. A link
  card (title, description, image, fetched once and stored) and embeds for video and Bluesky posts that send nothing to a third
  party until clicked. Reuse the link checker's SSRF guard. Confirm first that the references thread shares one fetch-and-store
  path. Board: Kit "Reading blocks" slice.
- **Pinned reference pane — M to L.** Open another post, a wiki page or the previous series part read-only beside the canvas,
  with copy-block between them. Open tabs exist (`lib/editor/openTabs.ts`); the cost is a fourth column on the Editor board and
  the layout state machine in `lib/editor/layout.ts`. Do last.

Left out on purpose: Vim keys (the Markdown view is a plain textarea), real-time collaboration (one author), dictation,
reader accounts.

## 10e. Code projects: a multi-file code block for posts (owner approved 2026-12-14; planned, none built)

Design, boards and decisions: `docs/redesign/CODEBASE.md`, boards `Codebase.dc.html` and `CodebaseBlock.dc.html`, ADR-111
(proposed). The owner approved the look and said to add all of it: reader, file explorer in the editor, VS Code project
reading, Run for projects, Copy all and Download zip, and a typed command set. This section only slots it into the plan; the
design doc is the spec. Markdown stays the single source: `:::codebase "title"` around ordinary fences, plus positional
`:::step <file> <lines>`. No new table, no migration. Limits 24 files and 64 KB per project (owner has not objected; revisit
after the first real project).

Build order, one package per step, each merged before the next starts:
1. **CP0 Fence change markers — M.** `ins="11"` and `del="9-10"` on a fence, with `+` and `−` in the gutter and screen-reader
   text. This is the "code diff and annotation markers" item in 10d, built once for both. Touches `crates/render`
   (`highlight.rs`, `html.rs`), the Block tab and the `cb-*` styles.
2. **CP1 Fenced code as a parser node — M.** Add `Node::Code` to `directive/mod.rs`, move fence rendering into
   `render_nodes`, delete `preprocess_code_blocks` and the `source_line_of_output_line` map, and make a fence closer at least
   as long as its opener. Bodies of leaf directives (callout, details) must still highlight fences inside them. No visible
   change to existing posts: the render snapshot tests and the codec benchmark must stay green. This is the prerequisite for
   everything below.
3. **CP2 `:::codebase` rendering and the reader — L (done 2026-12-18, #188).** Directive, diagnostics (missing step file, lines out of range, more
   than one entry, limits), server-rendered default view, `lib/codeProject/` state machine with Vitest tests wired by
   `DocInteractive`, the `cp-*` styles, phone Files sheet, keyboard and screen-reader behaviour, Copy all and Download zip.
   Check that feeds, EPUB and print show the files stacked.
3b. **CP2b Reader power features — L. (done)** Quick open (⌘P), find in project (⌘⇧F), line selection with Copy link and Copy lines,
   folding, view options (wrap, line numbers, dim unlit lines, text size, Diff or Result), Present, file references in steps as links,
   side by side on wide blocks. All view-only, remembered in the browser, each a view command on `lib/codeProject/`. Boards:
   `Codebase.dc.html` "Power features · the reader". Checklist in `docs/redesign/CODEBASE.md` ("Power features").
4. **CP3 Editor node and Project panel — L.** (CP3a pure model, commands and Checks: done. CP3b codec: done, as a Rust model-to-Markdown codec behind two WASM operations with the block staying a directive atom (ADR-111 addendum), not new ProseMirror nodes. CP3c the block's form: done (the explorer with inline new, rename and delete, tabs, a code area with line numbers, indent and auto-indent, the steps strip, and the Block tab with title, step details, file sizes and Checks with Fix; the "Readers can run it" switch and the drop zone come with CP5 and CP4). CP3d part 1 done: templates (slash and Insert menus) and colours plus lit step lines in the code area. CP3d part 2 done: steps list with drag and "Step from lines", find and replace (⌘⇧H), the command palette (⌘⇧P), move by drag in the explorer, Checks that open the file. The selection bubble is done too, so CP3 is complete.) TipTap `codebase`, `codeFile` and `codeStep` nodes, codec change
   (`editor/read.rs`, `write.rs`, `wire.rs`) and `DOCUMENT-GRAMMAR.md`, the explorer with context menu, drag, Move to…,
   rename and move rewriting step paths, undoable delete; steps that follow line edits and reorder by drag, find and replace in the project, templates, the command palette and Problems with fixes (board "Power features · the editor"). All actions are the typed command set in
   `lib/codeProject/commands` so the agent's tools (`docs/AGENT-PLAN.md`) share the same rules. Run the codec benchmark.
5. **CP4 Import — M.** (Done: folder, zip and workspace in a two-step dialog; the GitHub address is not built.) Folder, `.zip` and `.code-workspace` read in the browser with the skip rules and counts; suggested
   language and entry from manifests; never `.vscode/` or `.env*`. Optional public GitHub address through the server's GitHub
   client, with the same skip rules.
6. **CP5 Run for projects — M.** Runner request `{language, files, entry}` on a stdin payload, same container flags and
   limits; Rust `rustc --edition 2024`, Python, Node, Go; std only. The client still sends only `{slug, block}`. Depends on
   the owner enabling the runner profile (N1). **Done in code:** one runnable unit per project in the renderer (version 10), the
   runner's `Project` payload as a tar on stdin, the API's project lookup, the reader's header Run button, the "Readers can run it"
   switch in the block and Block tab; the Docker tests run in CI only (`--ignored`), so a real run waits for N1. See RUNNABLE-CODE.md.

GitHub-address import (the board's optional part) is built too: see CODEBASE.md.

Left out on purpose: crates and package installs in the runner, editing code in the reader, a diff step type (change markers
cover it).

## 10f. Editor ideas from the 2026-12-19 planning (planned, none built)

Asked on 2026-12-19 (owner, planning thread "Plan missing AI features"): helpful editor features and UI/UX improvements, then
"add all ideas to plan and checklist". None of these is in 10 to 10e or in AGENT-PLAN. Every new control gets a board section on
Editor or EditorParts first; sizes as in 10d. The recommended order after the agent build merges is 10d's reader corrections with
the Markdown twin, then notes and TODOs, then the small items below.

- **Paste a table — S.** Pasting CSV, TSV or a spreadsheet range (`text/html` table or tab-separated `text/plain`) makes a table
  block. Lives beside `extensions/markdownPaste.ts`; a test per clipboard shape.
- **Language on paste — S.** Pasted code gets its fence language detected with lowlight's `highlightAuto`, shown as a chip to
  confirm or change; nothing is set silently. Under a length floor (a few lines) no guess is made.
- **Go to heading — S.** ⌘J opens a typeahead over the draft's headings and blocks (`lib/editor/outline.ts`), Enter scrolls and
  focuses. Registered in the page's shortcuts so `?` lists it.
- **Section stats in the Outline — S.** Words, reading time and a local readability score per section beside each heading. Pairs
  with AGENT-PLAN W7 (review before publish), which uses the same numbers.
- **Compare any two revisions — M.** In History, pick two points and see a word-level diff; restore one block from either.
  Extends 2.2 (What changed, diff view) and reuses its diff.
- **Sidenotes — M.** Margin notes for technical asides: in the margin on wide screens, inline and collapsed on phones, plain text
  in feeds. A new directive (catalogue entry, codec, `DOCUMENT-GRAMMAR.md`), so the renderer version goes up; board first on Post
  and EditorParts.

Checklist:

- [ ] Paste a table
- [ ] Language on paste
- [ ] Go to heading (⌘J)
- [ ] Section stats in the Outline
- [ ] Compare any two revisions
- [ ] Sidenotes (board approved first)

## 10g. What applies from the owner's two feature lists (2026-12-19; planned, none built)

On 2026-12-19 the owner shared "Overengineered agentic blog: UI/UX, editor and AI co-authoring" and an agent harness checklist,
and asked to add what applies. Each item was checked against this plan, AGENT-PLAN and master's code. Agent items went to
AGENT-PLAN §63; this section holds the reader and editor items. Every new screen or control gets a board section first.

**New:**

- **`:::trace`, a recorded agent run in a post — L.** Readers scrub a real run exported from the assistant's history (AGENT-PLAN
  §63 H7): a step timeline, tool calls, tokens and cost per step, the state change at each step, child runs as a tree, and a
  provenance view that colours text by where it came from. Replay only: no model call ever runs for a reader. The snapshot is
  stored and content-addressed, so a post never points at a mutable run; publish checks refuse a missing one. A step is
  deep-linkable. New directive (catalogue entry, codec, `DOCUMENT-GRAMMAR.md`, renderer version), lazy-activated like other
  interactive blocks. Board first on Post and Kit.
- **Synced tabs — S.** `:::tabs sync="pkg"`: choosing `pnpm` in one tab group switches every group with the same key in the post,
  remembered in local storage. A new argument on the existing directive.
- **Numbered code annotations — M.** Numbered pins on code lines with their notes beside the block, the part of 10d's code
  markers item that CP0 did not build.
- **Citations in the Companion's answers — S.** Guest answers cite the paragraphs they used as chips that scroll to them (needs
  the guest helper to take slug and selection, AGENT-PLAN §62 B6).
- **Token footprint — S.** The Markdown twin's token count in the post's meta line and the editor's status bar, so a heavy post
  shows before publish. Ships with the twin (10d).
- **Per-block source toggle — S.** ⌘\ on a block shows its raw `:::` Markdown beside the rendered block, editable, round-tripped
  through the WASM codec; the whole-document Markdown view stays.
- **Directive autocomplete in the Markdown view — S.** Typing `:::` lists directives from the render catalogue with their
  arguments and variants, the same data the AI prompt uses.
- **Wrap blocks in a directive — S.** Select blocks and wrap them in a callout, details, tabs, grid or section from the selection
  menu; the reverse unwraps.
- **Insert lines from a GitHub file — M.** Paste a GitHub file address with a line range; the lines are stored as an ordinary
  fence with a source link (Postgres stays the source of truth), and a "Check for drift" action compares them with the file
  later. Reuses the GitHub import's host rules.
- **View transitions for the lightbox — S.** P1 skipped them for want of a board; draw them, then build.

**Already built on master:** ⌘K palette, graph with minimap, backlinks, series stepper, reader typography controls, link hover
previews, focus mode, numeral and ligature settings, text-fragment deep links, EPUB, print styles, lightbox, drag handles with
Alt+Up and Alt+Down, the lossless codec, the Block tab's argument editor, render diagnostics, filename tabs and line highlights
with Copy, change markers, prefetching and lazy activation.

**Already planned:** sidenotes (10f), Markdown twin and `llms.txt` (10d), scrollytelling (AGENT-PLAN W17), layered depth
(AGENT-PLAN §44), public MCP (an open owner decision).

**Left out, and why:** voice pair-reading, narrated audio and interface sounds (the owner ruled out anything spoken or
listened to); Vim keys (left out in 10d); CRDT and git sync of drafts (one author, Postgres is the source of truth); a reader
sandbox running the reader's own key or an in-browser model (cost and key risk; `:::trace` replays instead); spring physics
(the motion layer's time-based tokens already cover it); "run in your harness" CLI snippets (nothing to install).

Checklist:

- [ ] `:::trace` block (board approved first)
- [ ] Synced tabs
- [ ] Numbered code annotations
- [ ] Citations in the Companion's answers
- [ ] Token footprint
- [ ] Per-block source toggle
- [ ] Directive autocomplete in the Markdown view
- [ ] Wrap blocks in a directive
- [ ] Insert lines from a GitHub file
- [ ] View transitions for the lightbox (board first)

## 11. Harper in the WYSIWYG editor: what exists, what is wrong, how to fix it

### 11.1 What exists today (read from master)
- `backend/src/infra/grammar.rs`: `harper-core` 3, called through `POST /api/admin/grammar-check`. It builds the curated lint
  group and a **plain-English** document (`Document::new_plain_english_curated`) from whatever text arrives, per request, and
  returns `{start,end,kind,message,fix}` with offsets counted in Unicode scalar values. The only filter is "acronym or
  digit-bearing spelling hits are dropped".
- `frontend/components/editor/extensions/grammar.ts` + `lib/editor/grammarMap.ts`: a TipTap extension that debounces 800 ms,
  extracts text from the ProseMirror doc, sends it, maps offsets back, and draws wavy decorations with a hand-made popover
  (a `div.ed-pop`, already non-native). Toggle in the format strip, count in the right panel.
- Extraction **skips** `codeBlock` nodes and text with the `code` mark, and **contributes nothing** for inline atoms
  (`rawInline`, `footnoteReference`, inline images). Wikilinks are a mark whose visible label is kept. Links keep their text; URLs
  are attributes, so they never reach harper.
- Directive blocks are atoms holding source; their prose does not get underlines, and the planned fix (parse-driven runs in
  the same WASM as the renderer) is written in `docs/redesign/IMPLEMENTATION.md` §4 item 7 but not built.
- There is no personal dictionary, no per-rule switch, no "ignore once", and no test corpus.

### 11.2 Why embeds in a sentence still warn
The extractor **deletes** the span. "Use `cargo test` to run it" becomes "Use  to run it" — a double space and a missing
object, so harper reports repeated-space, missing-noun and agreement errors on text the author wrote correctly. Replacing it with
a letter like `x` is no better: "an `x`" flips to "a x", "the `x` are" breaks agreement. The fix is to treat each inline
non-prose span as a **placeholder with a chosen grammatical class**, not as nothing.

### 11.3 Can Harper work with Markdown at all? — the explicit answer
Yes, but not in the way "paste the raw file in" suggests. Three options, and a decision rule:
1. **Raw Markdown into the plain-English parser (what not to do).** Fences, `[text](url)`, `:::` directives, tables and
   `$math$` all look like prose to it. Many false warnings.
2. **Harper's own Markdown parser (to verify in a spike).** harper-core ships a Markdown parser (a `Document::new_markdown`
   constructor with options, built on `pulldown-cmark`, which treats code and URLs as non-lintable tokens and lints the visible
   text). I could not read the crate source in this environment, so treat the exact API as unverified; the spike's first
   job is to confirm it on harper-core 3 and measure it. Likely limits: it does not know this site's extensions (wikilinks,
   `:::` directives, `$math$`, footnote syntax, frontmatter), and it works on source positions, which suits the Markdown tab of
   the editor (`MarkdownView.tsx`) better than the WYSIWYG tab.
3. **Feed it prose we extract ourselves from the editor tree (recommended for the WYSIWYG tab).** The ProseMirror document is
   already the parsed structure, so we know exactly which node is prose. We build the text, replace inline embeds with
   placeholders, and keep our own offset map. No Markdown parsing is involved, so Markdown syntax cannot leak into the text.

**Go / no-go.** Build a corpus of the site's own published posts (seed posts plus the owner's real ones, ~50 posts, tagged by a
human as "no real error" after one pass). Measure **false-positive rate = warnings the owner rejects / warnings shown**, and
**warnings per 1000 words**. Go when, on that corpus, both hold: false-positive rate ≤ 15% and ≤ 3 warnings per 1000 words of
clean prose, with zero warnings inside code, URLs, directives and frontmatter. Compare options 2 and 3 on the same corpus and
ship the lower rate. If neither passes after the rules below are tuned, use the fallback.

**Fallback (always available, smaller scope).** Lint only **plain paragraphs and headings** (and list items and quotes),
**skip any sentence that contains an embed** (the whole span from the previous `.?!` to the next), and keep spelling checking on
everywhere except code. Fewer true positives, near zero false ones. This can ship first, behind the same toggle.

### 11.4 Where it runs
- **Recommended: WASM in the browser.** `backend/crates/render-wasm` already ships the renderer to the editor
  (`lib/editor/renderWasm.ts`); harper-core is pure Rust, so a `harper-wasm` entry in the same crate removes the network
  round-trip per keystroke, works offline, and stops sending drafts to the server. Cost: bundle size (the curated dictionary
  is a few MB; load lazily on first editor open, cache, and run inside a Web Worker). Measure before committing; if it is over
  budget keep the backend path.
- **Keep the backend endpoint** as the fallback and for the Markdown tab, with a `OnceLock` for the curated dictionary and lint
  group (they are currently rebuilt on every request, which is the first thing to fix).
- Either way, one shared Rust function `lint_runs(runs, profile, dictionary) -> issues` so both paths agree and the corpus test
  runs on it directly in `cargo test`.

### 11.5 What text is fed in
Walk the ProseMirror document (WYSIWYG) or the comrak AST (Markdown tab, directives) and emit **runs**: one run per prose
block (paragraph, heading, list item, table cell, quote line, directive prose field). Each run is a short string plus an offset
map back to editor positions. Each run is linted as its own `Document`, so a rule never spans an unrelated field. Profiles:
`prose` (full curated set), `heading` and `label` (sentence-level rules such as capitalisation and fragments turned off **by
rule name**, not by matching message text as `isFragmentInappropriate` does today).

Never part of a run: frontmatter, fenced and indented code, inline code *text*, URLs and link destinations, wikilink targets
(the visible label is kept), raw HTML, inline and block math, directive syntax lines and attributes, table pipes and rules,
footnote definitions' markers, image alt that is a filename, and anything inside `rawInline`/`rawBlock`.

### 11.6 Inline embeds: placeholders, not deletion
For every inline span that is not prose, substitute a placeholder of the right grammatical class, same length bookkeeping kept
in the offset map (offsets are mapped back through the substitution, so the underline lands on real characters and a warning
that falls inside a placeholder is dropped):

| Embed | Placeholder | Why |
|---|---|---|
| Inline code | a noun placeholder: a plural-neutral common noun that starts with a consonant sound, e.g. `thing` (singular) | "the `x` is" reads as a noun phrase; consonant start avoids a/an errors |
| Inline code used as a verb ("run `cargo test`") | same noun; verb-position code is rare and fine as an object | harper has no verb-phrase cases to trip |
| Wikilink `[[target\|label]]` | the label text itself (it is prose) | already kept |
| Link `[text](url)` | the visible text; URL never included | nothing to substitute |
| Inline math | a noun placeholder, `value` | "where $x$ is" works; "an $n$" is the risk below |
| Footnote ref `[^1]`, mention, emoji | removed **with** its leading space, so no double space | attaches to the previous word, not a grammatical slot |
| Image inline | removed with its adjacent space | decorative |
| Inline directive/embed (`:badge[..]`) | its visible text if any, else noun placeholder | |
| Bare URL | `link` | a bare URL stands for a noun |

Rules to keep the placeholder honest:
- **a / an.** Before a placeholder harper must not pick the article from the placeholder's sound. Suppress any `a`/`an`
  lint whose span touches a placeholder, and let the author's article stand. Same for "a/an" immediately after.
- **Plural and agreement.** Suppress subject-verb, "this/these" and countable-noun lints that touch a placeholder (code may be
  plural: "the `Vec<u8>` are copied"). Keep spelling, repeated word, and punctuation lints elsewhere in the sentence.
- **Sentence start.** If a sentence starts with an embed ("`cargo` is a tool"), do not apply the capitalisation rule to that
  first token; lint it normally only if it is prose.
- **Spacing and punctuation.** "`x`." and "(`x`)" and "`a`, `b`, and `c`" must keep the punctuation and spacing the author
  typed; the placeholder replaces only the span, never the characters next to it. Two embeds in a row ("`a` `b`") are collapsed
  into one placeholder to avoid "thing thing" repeated-word lints.
- **Alternative if placeholders still misfire:** split the run at each embed and lint the fragments separately with the
  fragment profile (sentence rules off). Weaker, but cannot produce article or agreement errors. The spike compares the two.

### 11.7 Controls and UI
- **Per-rule enable/disable.** The lint group exposes rule names; a "Checks" popover lists rules with toggles, saved in
  `site_settings` (or the user's settings), applied by rule name in `LintGroup` config.
- **Personal dictionary.** Words the owner adds (Rust, axum, Postgres, tokio, sqlx, comrak, Next.js, WASM, harper) are loaded
  into a mutable dictionary merged over the curated one. Stored as a table `dictionary_words(word, added_at)` or a settings
  list; seeded with the site's tech terms and every wikilink target, tag and topic name automatically (they are by definition
  not typos). "Add to dictionary" is a button in the popover; import/export as plain text.
- **Ignore once / ignore always for this phrase.** "Ignore once" stores a hash of (rule, span text, sentence) in the post's
  metadata so the same warning does not return after edits elsewhere; it is lost if the sentence changes, which is the
  intended behaviour.
- **Accept-fix UI.** Keep the custom popover (no native controls): message, the replacement as a primary button, "Ignore",
  "Add to dictionary", "Turn off this rule", arrow keys and Enter, Esc closes, focus returns to the editor. Show at most the
  top suggestion plus "more" for alternatives. Accepting is a single undoable ProseMirror transaction.
- **Debouncing and performance.** Re-check only the **runs that changed** (compare run text hashes), 600-800 ms after the last
  keystroke, in a Web Worker, cancelling stale requests (the `request` counter exists). A 5,000-word post should re-lint in
  well under 100 ms because only one or two paragraphs change; first full pass is allowed 1 s and shows no spinner. Decorations
  are rebuilt per run, not for the whole document. Disable on documents over a size cap and say so.
- **Panel.** Right panel lists issues by section with the count already shown; clicking scrolls to the span.
- **Noise control.** Severity buckets: spelling and typos always on; style rules default off until the corpus shows they are
  worth it.

### 11.8 Test corpus and acceptance
- `backend/crates/render-wasm/tests/grammar_corpus/` (or the shared crate): ~60 short cases of **sentences with embeds
  mid-sentence** — inline code at start, middle and end; two embeds adjacent; link text with an `a`/`an` before it; code as
  plural subject; math after "where"; footnote after punctuation; a wikilink with a label; bare URL; emoji; sentence ending in
  code. Each case has an expected issue count (usually zero). A second suite runs the **site's own posts** and prints the
  false-positive rate; CI fails on regressions beyond the go criterion.
- Unit tests: placeholder substitution keeps offsets exact (round trip: lint position maps to the original characters, with
  surrogate pairs and combining marks); an issue overlapping a placeholder is dropped; ignore-once survives unrelated edits.
- **Accept.** On the corpus: zero warnings inside code/URLs/directives/frontmatter, false-positive rate ≤ 15%, no new warning
  when an inline code span is wrapped around any word in a clean sentence (a property test: wrap each noun in backticks and
  assert the issue count does not increase).

### 11.9 Size and sequence
Spike (S, 1 day): confirm harper's Markdown API, build the 60-case corpus, measure options 2 and 3 and the placeholder
variants. Then fallback ship (S), placeholders (M), WASM move (M), dictionary/rules/ignore (M), directive prose fields
(depends on the parse-driven runs in IMPLEMENTATION.md §4 item 7). **ADR-084 (proposed)** records the input pipeline and where
it runs. Depends on nothing else; it is independent of the rest of this plan and can go any time.

## 12. ADR stubs added to ARCHITECTURE.md

081 reader identity for synced reading data; 082 backup offsite target and key custody; 083 replacing native comments with
mentions; 084 Harper input pipeline (extracted prose with typed placeholders, run in WASM). All marked proposed; each needs the
owner's decision before any build.

## 13. Work packages

One package per thread. Section numbers point at the detailed plan above; that text is the spec, this section is the split.
Waves follow the owner's order: 1 Reliability, 2 Discovery and Author tools, 3 Reader/Editor/Admin UI-UX, 4 Harper, 5 the rest.
Packages in one wave can run in parallel. Migration numbers start at 0042 and each package may use only its own range; unused
numbers stay gaps. ADR numbers start at 085 (081-084 are the proposed ones above). "Owns" lists the main files a package edits.

### Wave 1: Reliability
| ID | Package | Plan | Owns | Migrations / ADR | Depends on | Size |
|---|---|---|---|---|---|---|
| R1 | Backups with restore check, ops ingest endpoint | 4.1 | `scripts/backup.sh`, new `scripts/restore-check.sh`, `deploy/compose.prod.yml` (restore-check service), `backend/src/api/ops.rs`, `infra/backups.rs`, Settings > Site backup row, `docs/DEPLOY.md` | 0042-0044 · ADR 085 | none | M |
| R2 | Status and deploy page, uptime probe, rollback | 4.2, 4.3 | `api/status.rs`, `infra/site_status.rs`, `components/status/*`, `deploy/deploy.sh`, `deploy/ssh-deploy.sh`, `justfile` | 0045-0047 · ADR 086 | R1's `api/ops.rs` to post deploys | M |
| R3 | CI path filters and cost cuts | 4.4 | `.github/workflows/*`, `justfile` `ci-local` | none | none | S |

### Wave 2: Discovery and Author tools
| ID | Package | Plan | Owns | Migrations / ADR | Depends on | Size |
|---|---|---|---|---|---|---|
| D1 | Related posts from vectors | 2.1 | `app/document_detail.rs`, `infra/repo.rs` (related query), `infra/discover.rs`, `components/post/PostEndbar.tsx` | 0048-0049 | none | M |
| D2 | What-changed diff and public changelog | 2.2, 2.3 | `api/changes.rs`, `infra/changes.rs`, `components/post/WhatChanged.tsx`, `ChangeNotes.tsx`, new `app/changelog/*` | 0050-0052 · ADR 087 | none | M |
| A1 | Scheduling and draft-link finish | 3.1, 3.3 | `infra/scheduler.rs`, `infra/reviews.rs`, `api/reviews.rs`, `PublishingCalendar.tsx`, `components/review/*`, `app/r/*` | 0053-0054 | none | S |
| A2 | Post performance view | 3.2 | `api/analytics.rs`, `infra/analytics_repo.rs`, `components/admin/analytics/*` | 0055 | none | M |

### Wave 3: Reader, Editor, Admin UI/UX
| ID | Package | Plan | Owns | Migrations / ADR | Depends on | Size |
|---|---|---|---|---|---|---|
| U1 | UI base layer: skeletons, recovery errors, toasts with Undo, focus on route change, axe in CI | 10.5, 10.2, 10c | `app/**/loading.tsx`, `app/error.tsx` family, `components/ui/Skeleton*`, `lib/toast.ts`, `lib/useServerRecovery.ts` | none | none | M |
| U2 | Navigation: breadcrumbs, scroll memory, ⌘K recents/actions/headings, per-page shortcut help, Tip component, URL filter state | 10.2, 10c, 7 | `components/search/*`, `lib/shortcuts.ts`, `KeyboardShortcuts.tsx`, `components/header/*` (nav), new `lib/useUrlState.ts`, `components/ui/Tip.tsx` | none | U1 | M |
| U3 | Reader: size/spacing, up-next bar, selection toolbar, swipe between parts, ambient mode, lightbox/hovercard polish | 10.1, 10c | `components/post/*` (not `WhatChanged`/`PostEndbar` until D1/D2 merge), `components/series/*`, `lib/useReadingPrefs`, `styles/_reader.scss` | none | D1, D2 | M |
| U4 | Editor: autosave wording, outline, slash previews, paste-image upload, word goals, undo timeline and revision compare | 10.3, 8b, 10c | `components/editor/*` except `extensions/grammar.ts`; `lib/editor/*` except `grammarMap*` | none | D2 (compare view last) | L |
| U5 | Admin: Today card, saved filters, bulk undo, inline edit, shift-click select, keyboard drag-and-drop hook, checklist and tour, density, tables/forms | 10.4, 10.6, 10c | `components/admin/library/*`, `components/admin/settings/*`, `app/admin/page.tsx`, new `components/ui/Table*`, `Field*` | 0056-0057 (only if saved filters do not fit in settings) | U1 | L |

### Wave 4: Harper
| ID | Package | Plan | Owns | Migrations / ADR | Depends on | Size |
|---|---|---|---|---|---|---|
| H1 | Spike and corpus, fallback, placeholders, dictionary and rules, WASM move | 11 | `components/editor/extensions/grammar.ts`, `lib/editor/grammarMap*`, `infra/grammar.rs`, `api/grammar.rs`, `backend/crates/render-wasm` (harper entry) | 0058-0059 · ADR 084 (resolve with the spike's numbers) | none; can start in wave 1 | M-L |

### Wave 5: The rest
| ID | Package | Plan | Owns | Migrations / ADR | Depends on | Size |
|---|---|---|---|---|---|---|
| V1 | Browser-only reading: Continue reading, adaptive time, text-to-speech | 5.1-5.3 | `lib/readHistory.ts`, `ReadingTools.tsx`, a Home row | none | U3 | M |
| V2 | Timer leftovers: time in tab title, custom accent colour | 10.8 | `lib/focusTimer.ts`, `ThemePicker.tsx`, `lib/colorField.ts` | none | none | S |
| P1 | Performance: image pipeline, fonts, prefetch, view transitions, performance budget, visual-regression screenshots | 10b, 8b | `infra/storage.rs`, `frontend/public/fonts`, `frontend/parity/*`, one CI job | 0060-0061 | R3 | L |
| C1 | Content: tag cleanup, redirect manager, pinned posts, series templates, content calendar ideas | 10b, 10c | `api/topics.rs`, `infra/topics.rs`, `api/series.rs`, new `api/redirects.rs` | 0062-0066 · ADR 088 | none | L |
| S1 | Security: audit log, rate-limit dashboard and header trust fix, CSP report-only (passkeys/2FA only after their own ADR) | 10b | `infra/ratelimit.rs`, `infra/login_guard.rs`, new `infra/audit.rs`, `server.rs` headers | 0067-0070 · ADR 089-090 | R1 | M |
| X1 | Ops extras: error tracking, link checker, dependency updates | 8b | new `infra/errors.rs`, `infra/linkcheck.rs`, `.github/dependabot.yml` | 0071-0073 | R3, R2 | M |
| E1 | Reach: per-post OG images, share-a-quote cards | 6.1, 6.2 | `app/social/*`, `lib/socialCard.ts`, metadata in post/series/topic routes | none | none | M |
| Q1 | Accessibility mode: high contrast, dyslexia-friendly font, axe fixes, RTL groundwork, print stylesheet, microcopy audit | 10c, 10.6 | `styles/_a11y.scss`, `_print.scss`, `lib/comfort.ts` | none | U1 | M |
| K1 | Community: reactions, guestbook | 10b | `post/Like.tsx`, new reactions module, new `app/guestbook` | 0074-0076 | none | S-M |
| N1 | Runner follow-ups | 7 | `backend/crates/runner`, `docs/RUNNABLE-CODE.md` | none | owner enables the runner profile | S |
| CP | Code projects: CP0 fence markers, CP1 parser node, CP2 reader, CP3 editor and explorer, CP4 import, CP5 run | 10e, 10d | `crates/render` (`html.rs`, `directive/*`, `highlight.rs`), `editor/{read,write,wire}.rs`, `components/post/CodeProject*`, `components/editor/*` (Project panel), new `lib/codeProject/*`, `crates/runner`, `docs/DOCUMENT-GRAMMAR.md` | none · ADR 111 | CP5 needs N1 enabled | L (6 steps, in order) |
| G1 | GATED on ADR-081: reader accounts, synced highlights, notes, saved posts, position sync, reading lists | 5.4, 10c, 8b | new `api/me.rs`, `infra/readers.rs`, `lib/highlights.ts` | 0077-0084 · ADR 081 | owner decision | L |
| M1 | GATED on ADR-083: webmentions and Bluesky replies | 6.3 | new `api/mentions.rs`, `infra/mentions.rs`, `PostComments.tsx` | 0085-0087 · ADR 083 | owner decision | M |
| B1 | GATED on ADR-082: backup offsite copy and encryption | 4.1 | `scripts/backup.sh` (offsite step) | within R1's range | owner decision | S |

Next free migration after this table: **0088**. Next free ADR: **092**.

### Dependencies
R1 → R2, S1. R3 → P1, X1. D1, D2 → U3. D2 → U4 (compare view). U1 → U2, U5, Q1. U3 → V1. Everything else is independent.

### Status (tick in the PR that finishes the package)
- [ ] R1 · [ ] R2 · [ ] R3 · [ ] D1 · [ ] D2 · [x] A1 · [x] A2
- [ ] U1 · [x] U2 · [x] U3 · [ ] U4 · [ ] U5 · [~] H1 (placeholders, dictionary, rule switches, ignore done; WASM move and Checks list UI open)
- [x] V1 · [x] V2 · [x] P1 (view transitions skipped: no board; baselines come from the first CI run) · [x] C1 · [x] S1 · [x] X1 · [x] E1 · [x] Q1 (RTL: groundwork and lint only; full conversion waits for a second language, as planned) · [x] K1 · [x] N1 (gist/playground link waits on a board)
- [x] CP0 · [x] CP1 · [x] CP2 · [x] CP2b · [x] CP3 · [x] CP4 · [x] CP5 (code projects, 10e; design merged in #163 and #170)

Acceptance for each package is the **Accept** line of its plan section (2.1-2.3, 3.1-3.3, 4.1-4.4, 5.x, 6.x, 11.8).
