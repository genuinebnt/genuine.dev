# Registry facts come from a `lookup` pack at fixed hosts, and what comes back is outside text

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §61 wants the assistant to check what a post says about a package: the version, whether it is yanked, whether a
release has a known advisory. The references feature already has a hardened client for the registries.

## Decision
- A `lookup` contract holds two T0 reads. `lookup.package` (crates.io, the npm registry) gives the newest stable or asked-for
  version, yanked, oldest Rust needed, deprecated, engines, licence and the docs link; npm's per-version document has no
  release date, so none is claimed. `lookup.advisories` (OSV.dev) lists the advisories of one release with id, aliases,
  fixing releases and a link; an empty list is worded "no advisory listed", never "safe".
- Both run over `RegistryClient` (fixed hosts, no redirects, 512 KB cap, 10 s timeout) behind a small `Fetch` trait so tests
  never reach the network. Names and versions are validated before they reach an address. Answers are kept in memory for
  24 hours (packages) and 1 hour (advisories), 256 entries.
- The result sets `outside_text`: a package's description is its author's words, so a later write after reading it asks for a
  fresh Allow.
- `grammar.check` joins the `grammar` contract as a T0 read, registered apart from the T2 dictionary tools because a pack has
  one tier: Harper in-process with the owner's dictionary and rules, at most 20 000 characters, 40 issues, each with its
  exact quote.
- Tool names start with their domain name, so the plan's `package.info` and `vuln.check` are `lookup.package` and
  `lookup.advisories`.

## Why
Reusing the references' client means one place decides which hosts the server may reach. A connector contract would have
needed the owner to allow origins first. Not done: `paper.lookup` (the editor's references route already answers it; a tool
needs the POST read path), `browser.support`, `docs.lookup`, `asm.view`, `rust.check`, `bench.run`, `search.queries`.
