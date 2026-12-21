# Something found on the web is read by code before it can be proposed

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §58.3 (board A8, rung 8) says a plugin, skill or server found on the web is vetted before the assistant may propose it: provenance, a pin, a static scan, a plain-words summary of what it could reach, a sandbox trial, and a rewrite as the owner's own skill. Nothing in the app checked any of that.

## Decision
- `agent-pack::vet` takes a pasted candidate (a skill's text, or a server's `tools/list` answer, with its name, source and stated licence) and returns a report. Every check is code: provenance (an https source, a licence from a short allow-list), a SHA-256 pin of exactly what was read, a static scan, and a plain-words summary.
- The static scan fails on hidden characters, HTML comments, long encoded runs, phrases aimed at the assistant ("ignore previous instructions") and requests for keys or passwords; it warns on links to other hosts. For a server it flags each tool whose name changes something, that takes a free-form `command`, or whose schema accepts any extra property; a flagged tool starts off.
- `POST /admin/agent/vet` (owner only) runs it. Nothing is fetched, mounted or installed: the owner pastes what they found. A failed check marks the report blocked.
- The sandbox trial is reported "skipped, needs the runner" and rewriting a skill as the owner's own is not built; the report never passes a step it did not run.

## Why
Fetching would make the API reach out on the strength of a pasted link, and mounting would need the runner. Reading pasted text is a pure function that can be tested against a set of malicious examples. A scan by code is cheap and repeatable; it is not proof of safety, which is why the report keeps the trial and the owner's per-tool approval as separate steps.
