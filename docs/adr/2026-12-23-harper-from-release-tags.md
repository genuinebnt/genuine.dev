# Harper comes from its release tags, not crates.io

- Date: 2026-12-23
- Status: ✅ accepted
- Supersedes: nothing; ADR 2026-12-22-grammar-reads-blocks stands

## Context
The owner asked for every crate on its newest release, Harper included. Harper has tagged 3.3.0 and 3.4.0; crates.io has 3.2.0, and has skipped releases before. `backend/deny.toml`
allowed no git source at all.

## Decision
- `harper-core` is a git dependency on the tag `v3.4.0`. `Cargo.lock` pins the commit, so a moved tag changes nothing.
- `deny.toml` allows this one repository as a git source and no other.
- When crates.io has a release at least as new, go back to a plain version.

## Why
- 3.4 orders its fixes for a misspelled word by the words around it, and the editor offers only the first one. `OneOfTheSingular` no longer misfires here, so it is on again.
- It costs 3 MB in the binary and 4 MB of memory in the checker's helper process, and finds the same issues in the sample posts and both corpora.
- Rejected: staying on 3.2.0 until it is published (no date is given); a vendored copy or a fork (upgrades would stop being a version bump).
