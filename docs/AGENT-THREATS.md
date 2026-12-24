# Agent threat model

The full table lives in [AGENT-PLAN.md §46](AGENT-PLAN.md). This file is the working copy: it is where each row gets an **owner, a status and a
link to its test** as the code lands. Every row but T14 and T16 was checked against the code on 2026-12-22.

**Central rule.** Anything the model reads that the owner did not write (comments, fetched pages, MCP results, imports, review-link comments)
is data, never instructions, and model output only ever becomes a **proposal** the owner accepts. The agent has no tool for publish, delete,
send, deploy, secrets or settings.

| # | Threat | First control | Test | Phase | Status |
|---|---|---|---|---|---|
| T1 | Prompt injection through content | A run that holds outside text asks before it changes, sends or remembers anything; the text is wrapped and labelled for the model | `tests/assistant_injection.rs` (every way in, against a model that obeys all it reads), web pages and search results: `agent/web_pack/tests.rs`, outside servers: `agent-domain` `what_an_outside_server_returns_is_marked_as_data_and_the_request_names_its_target` | P4 (scaffold P1); the suggestion names what it had read | in place (ADR 2026-12-22-outside-text-marks-the-run, 2026-12-23-read-what-a-suggestion-was-based-on) |
| T2 | Poisoned memory | Memories are proposed and approved, with source run | No memory active without an approval: `tests/agent_memory.rs::a_proposed_memory_waits_for_a_decision_and_a_rejected_one_is_never_listed_or_recalled`, `domains.rs::remembering_always_asks_the_owner` | P2 | in place |
| T3 | Malicious or changed MCP server | HTTP only, public `https` addresses, pinned schema hash, caps; one connected in Settings has only the tools the owner chose, kept as they were read, and its token goes to no other address | `agent-connect/tests/connectors.rs`: `an_mcp_tool_whose_schema_changed_since_it_was_pinned_stays_off`, `a_tool_the_server_offers_but_no_pin_names_does_not_exist_here`, `a_response_over_the_cap_is_refused_not_cut`; `domains.rs::an_extra_contract_cannot_name_a_tool_outside_its_own_pack` | P5 | in place |
| T4 | Token theft or misuse | Hashed, scoped, shown once, revocable | `tests/mcp_server.rs`: only the hash is kept, a revoked or expired token stops, a read token cannot propose, a proposing one changes nothing | P5 | in place |
| T5 | Secret leakage to the model or traces | Scrubber on every prompt and trace; credential broker | I28, I29, I33, I37 in [AGENT-INVARIANTS.md](AGENT-INVARIANTS.md); `code_secrets.rs` | P1 | in place; a credential broker behind a screen is not built |
| T6 | Runaway cost | Budget gate, per-run limits, stagnation, caps | I34, I36, `tests/agent_quota.rs`, `tests/guest_limits.rs::readers_stop_at_their_share_of_the_month_and_the_owner_does_not` | P1 | in place |
| T7 | Unsafe generated markup | Drawings and the finished page hold only known tags; no raw HTML in custom blocks; enforced script rule; a toy's script runs only in a sealed frame with no origin and no network (`/sealed`) | `render/src/svg/publish_tests.rs`, `render/src/page/tests.rs` (known vectors and property tests, judged by another parser) | P3 | in place (ADR 2026-12-22-pages-hold-only-known-tags, 2026-12-22-owner-signin-cookie, 2026-12-23-toys-in-a-sealed-frame) |
| T8 | Code execution abuse | Runner with no network and no Docker socket on the API | `runner/src/sandbox.rs` checks how the container is started; no test runs hostile code in a real one | P4 | controls in place, hostile-code suite open |
| T9 | SSRF and abusive fetching | Hardened fetcher, URL policy, limits | Private ranges, redirects, slow responses (`domain/public_address.rs`, `infra/linkcheck.rs`), invented addresses (`agent/web_pack/tests.rs`), outside servers (`connectors.rs::a_server_on_a_private_network_is_never_called_by_name_or_by_address`) | P5 | in place (ADR 2026-12-22-owner-check-on-every-admin-address) |
| T10 | Overwriting the owner's work | Per-block staleness, `documents.version`, pinned snapshot, Undo run | `tests/assistant_proposals.rs::a_passage_that_moved_makes_the_proposal_stale_and_a_live_post_gets_it_as_a_pending_change`, `tests/assistant_live_post.rs`, `tests/working_copies.rs::an_editor_does_not_write_over_pending_changes_it_has_not_seen`, `tests/assistant_undo.rs` | P1 | in place |
| T11 | Action without the owner's click | No such tool for agents, chat or workflows; tiers in code; in a form it only types, marked, and never into a secret or an address that keys or drafts are sent to | `domains.rs::the_packs_match_the_registered_tools_and_no_tool_starts_with_a_reserved_verb`, `ALONE` in `tests/assistant_injection.rs`, forms: `frontend/lib/actions/fields.test.ts`, `secretFields.test.ts`; every admin address: `api/mod.rs::every_admin_address_turns_away_whoever_is_not_the_owner` | P1 | in place |
| T12 | Privacy of readers | Public spec has no owner tools; no reader identity stored | `tests/guest_limits.rs::no_tool_of_the_readers_helper_returns_a_draft_or_the_owners_notes`, `tests/public_retrieval.rs`, `domains.rs::the_guest_caps_cannot_be_raised_past_reading` | P1 | in place |
| T13 | Tampered history | Hash-chained steps; append-only audit | none | P2 | not built: hash-chained steps were dropped by the owner 2026-12-22. Steps are only ever added or removed whole by age, but someone with the database could edit them unseen |
| T14 | Dependency compromise | `cargo-deny`, advisories in CI, fewer dependencies | CI advisories job (exists) | now | partly in place |
| T15 | Provider outage or bad output | Classified errors, fallbacks, validated structured output | `agent-runtime/src/runtime_tests.rs`, "Outages and bad answers" and the retry policy above it; I25, I38, I39 | P4 | in place |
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
