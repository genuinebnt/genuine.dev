---
name: agent-build
description: Build protocol for the assistant (agent) work: read the plan, board and code before writing, never build from memory, tick the checklist in the same change. Use for any task under docs/AGENT-*.md or Agent.dc.html.
---

# Building the assistant (ADR-110)

The assistant is fully designed in `docs/AGENT-*.md` and `docs/redesign/Agent.dc.html`. Building it is following that design, not remembering it.

## Before writing anything

1. **Find the item.** Open `docs/AGENT-PLAN.md` §29 (master checklist) and the section the item points to. Read that whole section, plus the ground rules in §0 and the phase's rows in §1.
2. **Read what it depends on.** Follow every `§` reference in the item. `docs/AGENT-ARCHITECTURE.md` has the diagrams, `docs/AGENT-COMPANION.md` §8 the owner's decisions, `docs/AGENT-THREATS.md` the risks the item must answer, `docs/AGENT-ROLLOUT.md` the flag and rollback, `docs/AGENT-SPIKE.md` what P0 measured.
3. **Open the board section** for any screen in `docs/redesign/Agent.dc.html` and port it 1-1 (the parity harness decides). No screen is built without a board section; if one is missing, draw it and get it approved first.
4. **Check the code as it is today.** Plans age. Grep for the type, route or table before assuming it exists or is missing; read the module you will change; check the latest migration number on master; check the ADR list for the next free number.
5. **Check the repo rules:** `CLAUDE.md` (layering, no `unwrap`, docs discipline, tests worth writing), the `k-*` kit only (no old styles), additive migrations, `overscroll-behavior: contain` on scroll regions.
6. **If the plan and the code disagree, or the plan is silent, stop and say so.** Do not fill the gap from memory. Fix the plan in the same change, or ask.

## While building

- One checklist item (or a few that belong together) per change. Keep to the item's scope; propose extras instead of adding them.
- Respect the standing decisions: prepare-only (no tool publishes, schedules, deletes, sends or deploys), proposals not direct edits, no live code changes by the agent, Rust only in the API, new tools are code and go through review.
- Prefer a measured result to a claim. Performance items have bench gates in §8; run them and record the numbers.
- Write the tests the item names (state machine, budget, policy, sanitizer, idempotency, replay), not getters.
- Run `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test` for backend changes and the frontend checks for UI changes. Re-run only what failed.

## Finish in the same change

1. **Tick the checklist.** Change `- [ ]` to `- [x]` for what is done, in the item's own section and in §29, and add a short note (date, PR number, anything measured) where useful. Leave unfinished items unticked; never tick what was not verified.
2. Update `docs/CHANGELOG.md` (newest first), `docs/INDEX.md` if a doc or screen was added, `docs/ARCHITECTURE.md` (ADR row, diagrams) if structure or schema changed, and `docs/redesign/STATUS.md` or COVERAGE if a board was ported.
3. State in the PR which plan items it completes and which sections it followed.
4. Self-review against the five points in `CLAUDE.md` before declaring done.

## Red flags

- "I remember the plan says…" without opening it.
- A table, route, crate or setting named in the plan that you did not check exists.
- A screen with no board section.
- A checklist item ticked without a test, a bench or a run that shows it.
- A new tool, setting or screen added because it seemed useful.
