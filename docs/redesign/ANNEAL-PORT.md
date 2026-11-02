# Anneal port survey (2026-11-02)

Source: `genuinebnt/anneal` `web/src`, `.github/workflows/ci.yml`, `tools/`. Boards stay the source of truth for layout; "conflict" means anneal draws something no board does.

## Already ported (not repeated)
Tokens, type and spacing, k-* kit, motion and accent layer ([MOTION.md](MOTION.md)), graph (canvas, physics, interpolation), ⌘K palette (frecency, fuzzy, phrases, page-aware commands), `?` shortcuts help and `g` jumps, notifications panel, error and state pages, Select / ConfirmDialog / date, colour and number fields, progress-safety style CI check (destructive migrations), reduce-motion switch, offline page.

## Ranked candidates

| # | Candidate | In anneal | Value for the blog | Effort | Board conflict | Call |
|---|---|---|---|---|---|---|
| 1 | Auto-recover on server restart: the unavailable page polls the liveness route and reloads when it answers | `components/ConnectionBanner.tsx`, `connection.ts` | High: every master merge restarts the stack, so readers hit the 503 page mid-deploy | S | None, behaviour only; the 503 board is untouched | **Ported** (`lib/useServerRecovery.ts`, `app/error.tsx`) |
| 2 | Focus trap for modal dialogs | `components/useDialog.ts` | Medium: accessibility, Tab walked out of ConfirmDialog | S | None | **Ported** (`components/ui/useFocusTrap.ts`, `ConfirmDialog`) |
| 3 | Connection-lost bar (a top bar when a request fails, retry button) | `ConnectionBanner.tsx` | Medium for the admin editor and comments; readers mostly have SSR | M | Boards draw no such bar; needs a board first | **Ported** (`lib/connection.ts`, `components/ui/ConnectionBar.tsx` in the admin layout; the editor reports failed saves) |
| 4 | Comfort settings: zoom 100/110/125, high contrast, compact density as `<html>` attributes applied before first paint | `uiprefs.ts`, `e2e/comfort.spec.ts` | Medium (reading accessibility) | M | No board has these controls; Settings/ReaderPlus own the surfaces | **Ported** zoom and high contrast in the Appearance popover (`lib/comfort.ts`, `_comfort.scss`, boot script). Density skipped: the blog has no list whose lines hide, and reading line spacing already exists |
| 5 | One-time shortcut tips (a dismissible hint per unused shortcut) | `components/Tips.tsx` | Low-medium, helps discovery of ⌘K and `?` | S | No board | Skip unless a board adds it |
| 6 | Toast stack with Undo ("What I did") | `components/toasts.tsx`, `Notifications.tsx` | Medium for admin actions | M | Notifications board covers the panel, not toasts | **Ported** (`lib/toast.ts`, `ToastHost`, `showToast({ action })` for Undo); the editor's own toasts move over later |
| 7 | Skeleton loader | `components/Skeleton.tsx` | Low: pages are SSR; `k-shim` exists | S | None | Skip |
| 8 | Exact vector search ("find similar", meaning vectors, bge-small via candle) | `crates/api/src/meaning.rs`, `meaning.bin` | Medium: related posts and Discover could rank by meaning | L (model in image, embed step, CI cache) | Discover board already draws distance histogram | Skip for now: prod has no embedding provider |
| 9 | Playwright suite on a throwaway DB in CI | `web/e2e`, `ci.yml` | Medium: blog has parity only | M | None | **Ported** as a non-blocking smoke script (`frontend/smoke`, `npm run smoke`), a step in the parity CI job |
| 10 | Pinned/cached model + tool fetch scripts, `tools/check-*` CI guards | `tools/fetch-model.sh` | Low until #8 | S | None | With #8 |
| 11 | Docs conventions: PROGRESS.md as the single live record, HANDOFF.md, owner-rules block in CLAUDE.md | `docs/PROGRESS.md`, `docs/HANDOFF.md` | Medium: docs/redesign/PROGRESS.md and STATUS.md already cover it | S | None | Skip, already equivalent |
| 12 | Anneal-specific: FocusTimer, WelcomeBack (LeetCode return bar), Streaks, RecallCurve, IdeaDemo, SD figures, course and DSA pages, Workspace/LSP | various | None for a blog | | | Skip |
