# The runner takes a task, so the assistant can check and time a Rust snippet in the same sandbox

- Date: 2026-12-21
- Status: ✅ accepted
- Supersedes: none

## Context
Plan §61 wants `rust.check` (cargo check, clippy, rustfmt, miri on a snippet) and `bench.run` (a micro-benchmark twice, with a
range). The sandbox (ADR-080) only ran a block: one fixed command per language, source on stdin, no network, read-only root.

## Decision
- `RunRequest` gets a `task`: `run` (the default, so every stored request and caller is unchanged), `check`, `clippy`,
  `format`, `bench`. Everything but `run` is Rust-only and one block (a project is refused). The commands are fixed strings in
  `Language::task_command`, so the owner's code still never appears in an argument:
  `rustc --emit=metadata --error-format=json` (a snippet with no `fn main` is checked as a library),
  `clippy-driver` the same way, `rustfmt --check`, and an optimised build timed five times with `date +%s%N`, each run capped at
  eight seconds, stopping early once fifteen have passed (the wall budget is thirty, compile included).
- clippy and rustfmt are components the slim Rust image may lack. `RUNNER_IMAGE_RUST_TOOLS` points those two at an image that has
  them; unset, they use the Rust image and a missing component is reported as "not in this site's image", never as a clean pass.
  `runner images` lists it so the deploy pulls it.
- The API gains `POST /admin/code/check` and `POST /admin/code/bench` (owner only, 20 and 4 a minute, snippets up to 16 000
  characters). They share the runner's daily allowance, so a timing costs two runs. The assistant's `code.rust_check` and
  `code.rust_bench` (T0, read) call them as the owner through the router, like `lookup.paper` does.
- A timing is two separate containers, so it reports each one's fastest, median and slowest of five, the range over both,
  `steady` or `noisy` (medians within 15%), the machine as the container reported it, and a caveat that it is wall-clock of the
  whole process on one CPU of a shared machine. No single number, no "x% faster".
- A snippet that does not build or fails when run answers 400 with the reason; the tool returns that as a finding (`ran: false`),
  not as a broken tool.

## Why
(Miri, and an image with all three tools, came later: ADR 2026-12-24-a-pinned-image-of-rust-tools.) A task on the existing request reuses every sandbox limit and the daily budget instead of a second execution path. Not done: `miri`
(its sysroot has to be built or shipped in the image, which a thirty-second budget cannot do on first use, and no image here has
it), checking a whole code project, and any use from the editor UI. The commands were run by hand against a local toolchain;
the Docker path itself is not exercised here (no Docker in the sandbox).
