# A proposed demo or diagram is checked before the owner is offered it

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: none

## Context
AGENT-PLAN §34 W12 asks for runnable demos and Mermaid diagrams "with checks that must pass before the card appears".
Two places propose text: the editor composer, which calls the model itself, and the assistant's write tools. The only code
runner is the existing sandbox service, and the only Mermaid parser is the one in the browser.

## Decision
- The demo rule lives in `app::code_check::check_proposal`: each runnable block a change adds or edits is run twice through
  the `CodeRunner` port. A new one must state its expected output or assert something, and is refused on a site with no
  runner. An edit of existing runnable code is run when a runner exists.
- It is reached by `POST /api/admin/code/proposal`, by the editor composer directly and by the assistant's tools in
  `preflight`, where a failure returns to the model as invalid input and no card is made.
- Mermaid is parsed in the browser. The composer, "Make it visual" and the visual pass drop or correct an unreadable
  diagram before showing it. Cards for the assistant's own tool calls are made by the server, so there the card shows,
  with Accept held back and the reason on it.
- The composer sends a refused answer back to the model with the reason, at most twice.

## Why
- One rule in one place for both proposers. Model-written code runs only in the runner; the API never touches Docker.
- Rejected: a second Mermaid parser in Rust or running Mermaid in the runner image (a new dependency that would disagree
  with the page's own parser); trusting the model's claim that it ran the code.
- Known gap: rewrites that only reshape words (Shorten, Fix tone and the like) do not pass through the gate.
- Known gap: drafting jobs (ADR 2026-12-22-drafting-from-an-idea) append their sections to drafts without a card, so
  their demos and diagrams are not checked by this rule.
