# A proposal is checked by something that did not write it before the owner is asked

- Date: 2026-12-22
- Status: ✅ accepted
- Supersedes: escalate-on-failed-tools (the signal it counted)

## Context
Plan §16: generation and judging never share a context. Until now a proposal went straight to a card, and the only thing that could stop a bad one was the tool's own `preflight`. Escalation (ADR escalate-on-failed-tools) used "a tool result is an error" as its stand-in for a verdict because there was no verifier.

## Decision
`Tools::with_verifier` takes a `Verifier` (agent-ports). For every call that is about to become a card the driver asks it for a `Verdict` (agent-core) after the tool's own preflight. `Pass` shows the card. `Fail(findings)` is answered to the model as an `InvalidInput` error that begins `The check turned this proposal back:` with each finding, and nothing reaches the owner. This happens at most `MAX_REPAIRS` (2) times per tool per run; after that the card is shown, preceded by a `checked` frame carrying the findings, so the card says what is still wrong instead of hiding it. A `checking` frame is sent while the verifier runs so the wait is not silent.

The app's `Checker` (infra/agent/verify.rs) runs rules first (code fence that never closes, a `:::` directive the renderer calls an error, placeholder text, a link with no address, a script tag, empty alt text, a change over 20 000 characters) and only then the critic, one model call with its own rubric that sees the owner's request and the proposal, never the run's messages. Only arguments with words in them are judged (`replacement`, `markdown`, `body`, `content`, `new_text`, `title`, `summary`, `alt_text[].alt`); anything else passes. A critic whose answer cannot be read, or that fails, passes the proposal and logs it: a fault in the check never holds up the owner.

The critic's model is the route of an agent named `verifier` in the assistant contract (primary `fast`, fallback `balanced`), so the owner picks it in the same routing table as every other agent, and it can be switched off like any model route. `fast` is now a route admin agents may name.

Escalation reads the verdict: `Escalating` steps up one size when the last two tool results in the conversation are check rejections (recognised by the prefix), and goes back as soon as any other result arrives. A tool that fails for another reason no longer escalates; the run's own error limit still handles it. The wire contract gains the frames `checking` and `checked` (0.9.0).

## Why
It is the smallest thing that follows §16: separate context, rules before a model, a bounded repair loop, findings on the card, and the "fails twice, move up a size" rule of §18 using a real verdict. Rejected: running the critic as a full child run (a tool-less agent with one step costs the same tokens plus the hub, the log and the budget slicing); a rejection count stored with the run (a resumed run may get one more round, never fewer, which is harmless); contrast, overflow and screenshot checks (they need a browser, §16 P6, and are not claimed).
