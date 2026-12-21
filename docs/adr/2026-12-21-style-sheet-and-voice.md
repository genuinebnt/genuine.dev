# The style sheet is one capped text the owner owns, and the voice is measured by code

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §5 and §48 want a style sheet (at most 2 KB, always in the prompt) and a voice fingerprint that proposes it. Until now the only
"always" text was a pinned memory, and the Clean up check for "superseded by the style sheet" had nothing to compare with. The board
for the sheet exists (Agent.dc.html "Always in the prompt"); the board for the measured voice was drawn on the agent boards canvas as A12.

## Decision
- The sheet is one `site_settings` row (`agent_style_sheet`), at most 2,048 bytes, edited on the Memory page and saved with
  `PUT /admin/agent/style-sheet`. Every run's opening puts it first, ahead of the recalled notes, as the owner's style rules that never
  change what the assistant may do (`style_sheet::with_notes`). It is not a memory: it is never recalled, ranked, trashed or embedded.
- `POST /admin/agent/voice/read` measures the owner's newest 60 published posts (`origin = 'owner'`, so sample content is never read) in
  code, with no model: sentence length (the middle half), first-person and padding-word rates, terms always spelled one way (a
  hyphenated term used at least three times with no closed or spaced variant), padding words never used, and whether code comes before
  the fourth paragraph. Fewer than three posts claims nothing; habits need 3,000 words. Each proposed line carries its evidence ("31 of 42
  posts"). Nothing is saved: lines are added to the sheet one by one or all at once, then saved by the owner.
- The browser-side drift meter in the editor (`frontend/lib/editor/voice.ts`) is a separate, older measurement of paragraphs; this one
  reads whole posts on the server for the sheet. They share no code because one runs where the draft is typed.

## Why
- A separate row keeps the sheet small and predictable and lets "Clean up" compare notes against it later.
- Measuring in code means the first-run step "Your voice" spends nothing and is the same each time. Phrasing the sheet with a model is
  left out for now (the board lists it as optional, with its cost shown first).
- Rejected: storing the measured numbers (the plan says only numbers are kept; they are cheap to read again and a stored copy would
  go stale), and reading drafts (only what is published is the owner's settled voice).
