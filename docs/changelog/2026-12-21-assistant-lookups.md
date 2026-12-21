## The assistant can check packages, advisories and prose (plan §61)
- New `lookup` contract with two T0 reads: `lookup.package` (crates.io and the npm registry: newest stable or asked-for release, yanked, oldest Rust needed, deprecated, engines, licence, docs link) and `lookup.advisories` (OSV.dev: advisories for one release with id, fixing releases and link; an empty answer says "no advisory listed", never "safe").
- Fixed hosts through the references' hardened client (no redirects, size cap, timeout); names and versions validated; answers kept 24 h and 1 h; the result is marked outside text. Unit tests use a stand-in registry.
- New `grammar.check` T0 read in the `grammar` contract: Harper with the owner's dictionary and rules on a passage (at most 20 000 characters), each issue with its exact quote and fix, so a wording fix can be proposed with `docs.replace_text`. Tested against Postgres.
- The assistant's prompt names the three tools; the admin roster has 66 tools.
- Not done: `paper.lookup`, `browser.support`, `docs.lookup`, `asm.view`, `rust.check`, `bench.run`, `search.queries`. Nothing ticked: no live run yet (plan §0). ADR `2026-12-21-registry-lookups`.
