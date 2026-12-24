# Clippy, rustfmt and Miri come in an image of our own, pinned to one nightly

- Date: 2026-12-24
- Status: ✅ accepted
- Supersedes: the "Not done: miri" part of ADR 2026-12-21-runner-tasks, and its rule that clippy and rustfmt fall back to the Rust image

## Context
The slim Rust image has no clippy, rustfmt or Miri, so `code.rust_check` answered "not in this site's image" on production. Miri also needs its own build of the standard library, which takes longer than a run may last and needs the network a run does not have.

## Decision
`backend/Dockerfile.rust-tools` holds one dated nightly with the three tools and Miri's standard library already built. The runner uses it for `clippy`, `format` and the new `miri` task, under the tag in `RUST_TOOLS_IMAGE` (`crates/runner/src/language.rs`), which names that nightly; a test holds the two dates together. CI builds the image for the sandbox tests of a pull request and, on master, pushes it to the site's registry when that tag is not there yet. A deploy pulls it once.

`miri` runs the snippet's tests, or its `main` when it has none, with the same limits as every other run: no network, a read-only root, 30 seconds. A snippet with neither is told there is nothing to run, which is not a clean result.

## Why
Miri only exists on nightlies and some nightlies ship without it, so following the moving `nightly-slim` tag would switch the check off without anyone noticing. To move to a newer one, change the date in the Dockerfile and in the constant. Rejected: installing the tools at run time (no network, and minutes), and adding them to the image readers' Rust blocks run in (it would double a download that every deploy waits for, for tools only the owner uses).
