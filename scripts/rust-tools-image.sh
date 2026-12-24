#!/usr/bin/env bash
# Prints the name of the image with clippy, rustfmt and Miri, from the one place that sets it.
set -euo pipefail
sed -n 's/^pub const RUST_TOOLS_IMAGE: &str = "\(.*\)";$/\1/p' "$(dirname "$0")/../backend/crates/runner/src/language.rs" | grep .
