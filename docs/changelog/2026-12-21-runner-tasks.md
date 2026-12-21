## Assistant: check and time a Rust snippet in the sandbox (plan §61 rust.check, bench.run)
- Runner: `RunRequest.task` (`run`, `check`, `clippy`, `format`, `bench`; Rust only, one block); `RUNNER_IMAGE_RUST_TOOLS` for an image with clippy and rustfmt; `runner images` lists it.
- API: `POST /admin/code/check` (compile, clippy, format; diagnostics with line, column, the source line, label and help, or the rustfmt diff) and `POST /admin/code/bench` (two containers, five timed runs each, range, steady or noisy, machine and caveat); both classified T0 in `admin_ops`.
- Assistant: new `code` contract with `code.rust_check` and `code.rust_bench` (T0); roster 71. A snippet that does not build is reported as a finding, a missing clippy as "not in this image".
- Not built: miri, projects, editor buttons. Not run against Docker here.
