# Claims, contradictions and code checks in the editor

What the editor's AI tab and Checks tab do about the facts and the code in a draft. Plan: `AGENT-PLAN.md` §34 W3, W4, W5.
Every card only reads and proposes; nothing here edits a post.

| Part | Where | What it does |
|---|---|---|
| Claim extractor | `backend/crates/render/src/claims/` (`detect`, `prose`) | Sentences that state a figure, date, version, quote, "studies show" or an absolute, with the links they cite. Runs in the browser through WASM and on save on the server. |
| Verifier | `app/claim_check.rs`, `POST /admin/claims/verify`, `ClaimsCard` | Reads the page a claim cites, shows the page's own sentence; a model may be asked only when rules cannot tell and must quote words that are really on the page. |
| Claim index | table `document_claims`, `DocumentIndexRepository::replace_claims`, ADR `claim-index` | Rewritten on every save, filled for old posts by the startup re-render (`RENDERER_VERSION`). Readers keep published posts only. |
| Contradiction check | `render::claims::compare`, `app/contradiction_check.rs`, `POST /admin/claims/compare`, `ContradictionsCard`, ADR `contradiction-check` | Pairs of sentences with a shared subject and a different figure in the same unit; a judge must quote both sides. Without a model: "check it", untested. |
| Test all blocks | `app/code_check.rs`, `infra/runner.rs`, `api/code.rs`, `useCodeBlocks`, `CodeBlocksGroup`, ADR 200 | Runs each runnable block twice in the sandbox runner (two at a time), compares with the output the post gives, flags flaky ones, up to three fix rounds. |

## Rules that hold
- A verdict reads "supported" or "disagrees" only with the source's own words beside it; a quote the model gives that is not in its sentence downgrades the answer.
- Contradiction candidates are generous on purpose: `tests/contradiction_eval.rs` fixes what must and must not be flagged. Counts are never compared; sizes and durations are compared in a base unit.
- Testing a draft needs a configured runner (`RUNNER_URL`), not the reader-facing `code_runner` switch. Timings are indicative: the runner shares one CPU.

## Not built
- Live model runs of the verifier and the judge (need an owner key); their accuracy on a real model is unmeasured.
- Inbox chips "contradiction" and "links": the inbox lists waiting agent tool calls, so they need a background post-publish producer.
- Embeddings for claims with no figure; outdated-mention detection; package and paper lookup for version claims.
- A Docker sandbox run of Test all blocks: tests used a stand-in runner and the runner's own service over a socket.
