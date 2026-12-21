# Agent specs are stored as append-only drafts and checked by the same rules the host compiles with

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §36 makes an agent a TOML spec, and board A11 draws a spec editor with a form beside the text. The assistant's agents today come from domain contracts, not from spec text, so a stored spec has nothing to run it yet.

## Decision
- `agent_specs(name, version, toml, content_hash, note, created_at)` holds one row per saved version and is never edited; rolling back is saving an older text as the next version. A save must read as a spec and carry a version above the stored ones; the other checks are advice.
- `agent_pack::spec_check::check` is the only place the checks live: the text reads, the name is free, packs are installed, extra tools exist, the tier and limits are within `Audience::Admin.caps()`, the version is new, and a last `compile` catches any rule it does not name. It is pure and table-tested; the API only supplies the owner's installed `PackSet`.
- `POST /admin/agent/specs/render` turns the form's JSON into TOML (`AgentSpec::to_toml`) so the form and the text edit one thing and the server is the only parser.
- A stored spec is a draft. Nothing turns one on, and "Run on sample tasks" and "Turn on" from the board are not built: they need the runtime to load specs from the store and eval cases to be stored.
- The routes sit in their own module under const paths, so the assistant-tool classification does not list them; they are owner screens.

## Why
One check function keeps the editor and the host's compile from drifting, and the ceiling cannot be raised from the form because the form has no such field and the check refuses it. Append-only versions give diff and rollback with no extra machinery. Rejected: parsing TOML in the browser (a second parser that would drift) and running stored specs now (a runtime change this board does not ask for).
