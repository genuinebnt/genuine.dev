## The assistant looks up npm functions and runs Miri
- `lookup.docs` also answers for npm packages and Node's modules: how a function is declared in the release the post names, whether it is deprecated, and that it is gone when it is (ADR 2026-12-24-npm-types-read-from-the-published-files).
- `code.rust_check` can run Miri, which finds use after free, data races and leaks in a snippet's `unsafe` code.
- Clippy, rustfmt and Miri come from an image of our own, so they work on the live site; before, clippy and rustfmt answered "not in this site's image" there (ADR 2026-12-24-a-pinned-image-of-rust-tools).
- `tests/assistant_packages.rs` plays eight questions about misspelt, missing, taken-back and out-of-date packages through the real tools; `frontend/parity/live/ai-flows.mjs` asks a real model the same ones.
