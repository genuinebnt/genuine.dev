//! Not a test: `cargo test -p agent-wasm --test assemble_example -- --ignored` rewrites the example's `.wasm` from its `.wat`
//! and prints the hash its contract must pin.
#![allow(clippy::expect_used)]

#[test]
#[ignore = "rewrites checked-in files; run by hand when the .wat changes"]
fn assemble_the_example() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/sum-numbers");
    let text = std::fs::read_to_string(dir.join("sum_numbers.wat")).expect("read wat");
    let bytes = wat::parse_str(&text).expect("assemble");
    let hash = agent_wasm::sha256_hex(&bytes);
    std::fs::write(dir.join(format!("{hash}.wasm")), &bytes).expect("write");
    println!("{hash}");
}
