## Every Rust crate on its newest release

- **Upgraded:** about 140 compatible versions, and eight that change their API: `comrak` 0.59 to 1.4, `jiff` 0.2 to 1.1, `jsonwebtoken` 11 to 12, `rig-core` and
  `rig-agent` 0.46 to 0.47, `toml` 0.9 to 1.2, `testcontainers` 0.28 to 0.29, `axum-prometheus` 0.10 to 0.11. The sample posts and the docs render and pass through the editor
  exactly as before (82 documents compared).
- **Harper 3.2 to 3.4**, from its release tag, because crates.io stops at 3.2 (ADR 2026-12-23-harper-from-release-tags). Its fixes for a misspelled word now fit the
  sentence: "refered" becomes "referred", not "referee". The 42 sample posts keep their 34 issues and every planted mistake is still found.
- **A grammar rule is back:** `OneOfTheSingular` ("one of the fastest queue") no longer misfires on the project's prose, so it is no longer left out.
- **The editor keeps link addresses that are still needed.** Opening a post and saving it dropped every `[label]: address` line, which broke a link inside a footnote and lost an
  address nothing used yet. A line stays unless every link that names it was given the address itself (comrak's `leave_link_reference_definitions`).
- `RENDERER_VERSION` is 38, so stored pages follow comrak's small rule changes.
- **Tried and left out:** `similar` 3.3 can place a change where git would (`indent_heuristic`), but only through an API that made the editor's WASM 450 KB (a third) larger.
- An empty `JWT_SECRET` is refused as a signing key in every build, not only at the start of a release build (`jsonwebtoken` 12).
- A formula may end in an escaped backslash (`$a\\$`), and `\$` works inside `$$…$$`: comrak's rules since 1.2, which the editor now follows too.
- comrak 1.2 and 1.3 also close several ways a short text could make the renderer work for a very long time.
- **A proposed change in a narrow column** keeps "Tweak this block" and its button on one line; the button used to drop to a line of its own (found by the layout check).
