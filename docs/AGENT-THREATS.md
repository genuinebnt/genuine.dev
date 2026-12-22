# Agent threat model

The full table lives in [AGENT-PLAN.md §46](AGENT-PLAN.md). This file is the working copy: it is where each row gets an **owner, a status and a
link to its test** as the code lands. T1 and T7 were brought up to date on 2026-12-22; a row that still says *planned* may be further
along than that, so check the code.

**Central rule.** Anything the model reads that the owner did not write (comments, fetched pages, MCP results, imports, review-link comments)
is data, never instructions, and model output only ever becomes a **proposal** the owner accepts. The agent has no tool for publish, delete,
send, deploy, secrets or settings.

| # | Threat | First control | Test | Phase | Status |
|---|---|---|---|---|---|
| T1 | Prompt injection through content | A run that holds outside text asks before it changes, sends or remembers anything; the text is wrapped and labelled for the model | `tests/assistant_injection.rs` (every way in, against a model that obeys all it reads), web pages and search results: `agent/web_pack/tests.rs`, outside servers: `agent-domain` `what_an_outside_server_returns_is_marked_as_data_and_the_request_names_its_target` | P4 (scaffold P1) | in place (ADR 2026-12-22-outside-text-marks-the-run) |
| T2 | Poisoned memory | Memories are proposed and approved, with source run | No memory active without an approval event | P2 | planned |
| T3 | Malicious or changed MCP server | HTTP only, allowlist, pinned schema hash, caps | Changed schema disables the tool | P5 | planned |
| T4 | Token theft or misuse | Hashed, scoped, shown once, revocable | Max-scope token still cannot call a missing tool | P5 | planned |
| T5 | Secret leakage to the model or traces | Scrubber on every prompt and trace; credential broker | Planted secrets never leave | P1 | planned |
| T6 | Runaway cost | Budget gate, per-run limits, stagnation, caps | Always-another-tool stub stops | P1 | planned |
| T7 | Unsafe generated markup | Drawings and the finished page hold only known tags; no raw HTML in custom blocks; enforced script rule | `render/src/svg/publish_tests.rs`, `render/src/page/tests.rs` (known vectors and property tests, judged by another parser) | P3 | in place (ADR 2026-12-22-pages-hold-only-known-tags, 2026-12-22-owner-signin-cookie) |
| T8 | Code execution abuse | Runner with no network and no Docker socket on the API | Hostile-code suite | P4 | planned |
| T9 | SSRF and abusive fetching | Hardened fetcher, URL policy, limits | Private ranges, redirects, slow responses (`infra/linkcheck.rs`), invented addresses (`agent/web_pack/tests.rs`) | P5 | in place |
| T10 | Overwriting the owner's work | Per-block staleness, `documents.version`, pinned snapshot, Undo run | Concurrent-save tests | P1 | planned |
| T11 | Action without the owner's click | No such tool for agents, chat or workflows; tiers in code | Enumerating registry test | P1 | planned |
| T12 | Privacy of readers | Public spec has no owner tools; no reader identity stored | Public spec resolves no owner tool | P1 | planned |
| T13 | Tampered history | Hash-chained steps; append-only audit | `agentctl verify` on a doctored log | P2 | planned |
| T14 | Dependency compromise | `cargo-deny`, advisories in CI, fewer dependencies | CI advisories job (exists) | now | partly in place |
| T15 | Provider outage or bad output | Classified errors, fallbacks, validated structured output | Fault-injection suite | P4 | planned |
| T16 | The owner, tired | Safe defaults, policy dry run, Undo run | Settings default tests | P1 | planned |

## Review checklist for any new pack, tool, MCP server or directive

- [ ] Which row of the table above does it touch, and does that row's control still hold?
- [ ] Does it read content the owner did not write? Then it returns `ToolOutput::outside`, and a page or client that sends such text says so.
- [ ] May a fooled model use it with nobody asked? `ALONE` in `tests/assistant_injection.rs` holds the answer for every tool.
- [ ] Can it cause an effect? Which effect class and tier? Is there a switch to turn it off without a deploy?
- [ ] Does it add network access, files, secrets or new stored data? Is the data covered by retention and export (§49)?
- [ ] Is there an adversarial test, and does the scrubber cover its outputs?
- [ ] Does it appear in the generated tool reference and the Settings permissions table?

## Residual risk, plainly

A model can still make a wrong or manipulative suggestion that looks fine; verifiers and the owner's review are the control. Injection
defences reduce but never remove risk, which is why the agent cannot act on its own. What is sent to the provider is listed on the Data and
privacy page (§42); what the provider does with it is the provider's policy.
