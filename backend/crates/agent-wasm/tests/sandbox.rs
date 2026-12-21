//! What the sandbox holds a module to: fuel, memory, imports, sizes and the calling convention.

#![allow(clippy::expect_used)]

use std::collections::BTreeSet;

use agent_domain::WasmLimits;
use agent_wasm::{Failure, Sandbox};
use serde_json::json;

fn bytes(text: &str) -> Vec<u8> {
    wat::parse_str(text).expect("the test module assembles")
}

fn none() -> BTreeSet<String> {
    BTreeSet::new()
}

fn small() -> WasmLimits {
    WasmLimits {
        fuel: 100_000,
        memory_kib: 128,
        input_bytes: 1024,
        output_bytes: 256,
    }
}

/// A module that answers `{}` and does `body` first.
fn module(body: &str) -> Vec<u8> {
    bytes(&format!(
        r#"(module
            (memory (export "memory") 1)
            (data (i32.const 2000) "{{}}")
            (func (export "alloc") (param i32) (result i32) (i32.const 1024))
            (func (export "run") (param i32 i32) (result i64)
              {body}
              (i64.or (i64.shl (i64.const 2000) (i64.const 32)) (i64.const 2))))"#
    ))
}

fn run(module: &[u8]) -> Result<agent_wasm::Outcome, Failure> {
    Sandbox::new().run(module, "run", &json!({}), &none(), &small())
}

#[test]
fn a_module_that_follows_the_convention_answers_in_json() {
    let done = run(&module("")).expect("runs");
    assert_eq!(done.value, json!({}));
    assert!(
        done.fuel_used > 0 && done.fuel_used < 1000,
        "{}",
        done.fuel_used
    );
}

#[test]
fn a_loop_that_never_ends_runs_out_of_fuel() {
    let failure = run(&module("(loop $forever (br $forever))")).expect_err("stopped");
    assert_eq!(failure, Failure::OutOfFuel(100_000));
}

#[test]
fn recursion_without_end_traps_instead_of_taking_the_process_down() {
    let spin = bytes(
        r#"(module
            (memory (export "memory") 1)
            (func $down (call $down))
            (func (export "alloc") (param i32) (result i32) (i32.const 0))
            (func (export "run") (param i32 i32) (result i64) (call $down) (i64.const 0)))"#,
    );
    assert!(matches!(run(&spin), Err(Failure::Trapped(_))));
}

#[test]
fn growing_memory_past_the_cap_traps() {
    // The cap is 128 KiB, two pages; asking for ten more must stop the module rather than answer -1 and carry on.
    let failure = run(&module("(drop (memory.grow (i32.const 10)))")).expect_err("stopped");
    assert!(matches!(failure, Failure::Trapped(_)), "{failure:?}");
}

#[test]
fn a_module_that_starts_bigger_than_its_cap_does_not_start() {
    let big = bytes(
        r#"(module
            (memory (export "memory") 40)
            (func (export "alloc") (param i32) (result i32) (i32.const 0))
            (func (export "run") (param i32 i32) (result i64) (i64.const 0)))"#,
    );
    assert!(matches!(run(&big), Err(Failure::Trapped(_))));
}

#[test]
fn an_import_the_contract_did_not_grant_stops_it_before_it_runs() {
    for (import_module, name) in [
        ("host", "log"),
        ("env", "fetch"),
        ("wasi_snapshot_preview1", "fd_write"),
    ] {
        let wanting = bytes(&format!(
            r#"(module
                (import "{import_module}" "{name}" (func (param i32 i32)))
                (memory (export "memory") 1)
                (func (export "alloc") (param i32) (result i32) (i32.const 0))
                (func (export "run") (param i32 i32) (result i64) (i64.const 0)))"#
        ));
        let failure = run(&wanting).expect_err("refused");
        assert_eq!(
            failure,
            Failure::ForbiddenImport {
                module: import_module.into(),
                name: name.into()
            }
        );
    }
}

#[test]
fn the_log_function_works_only_when_the_contract_gave_it() {
    let logging = bytes(
        r#"(module
            (import "host" "log" (func $log (param i32 i32)))
            (memory (export "memory") 1)
            (data (i32.const 2000) "{}")
            (data (i32.const 3000) "hello")
            (func (export "alloc") (param i32) (result i32) (i32.const 1024))
            (func (export "run") (param i32 i32) (result i64)
              (call $log (i32.const 3000) (i32.const 5))
              (i64.or (i64.shl (i64.const 2000) (i64.const 32)) (i64.const 2))))"#,
    );
    let granted: BTreeSet<String> = ["log".to_owned()].into();
    let done = Sandbox::new()
        .run(&logging, "run", &json!({}), &granted, &small())
        .expect("runs");
    assert_eq!(done.logs, vec!["hello".to_owned()]);
    assert!(matches!(
        run(&logging),
        Err(Failure::ForbiddenImport { .. })
    ));
}

#[test]
fn a_start_function_is_refused() {
    let starting = bytes(
        r#"(module
            (memory (export "memory") 1)
            (func $start)
            (start $start)
            (func (export "alloc") (param i32) (result i32) (i32.const 0))
            (func (export "run") (param i32 i32) (result i64) (i64.const 0)))"#,
    );
    assert!(matches!(run(&starting), Err(Failure::BadModule(_))));
}

#[test]
fn bytes_that_are_not_a_module_are_refused() {
    assert!(matches!(run(b"not wasm"), Err(Failure::BadModule(_))));
    // Text is not accepted either: the pinned bytes are what runs.
    assert!(matches!(run(b"(module)"), Err(Failure::BadModule(_))));
}

#[test]
fn a_module_over_the_sandbox_ceiling_is_refused() {
    let padded = bytes(&format!(
        r#"(module (memory (export "memory") 1) (data (i32.const 0) "{}"))"#,
        "a".repeat(2 * 1024 * 1024)
    ));
    assert!(matches!(run(&padded), Err(Failure::BadModule(_))));
}

#[test]
fn arguments_over_the_limit_are_refused_before_the_module_sees_them() {
    let failure = Sandbox::new()
        .run(
            &module(""),
            "run",
            &json!({ "text": "x".repeat(2000) }),
            &none(),
            &small(),
        )
        .expect_err("too long");
    assert!(matches!(failure, Failure::InputTooLarge { max: 1024, .. }));
}

#[test]
fn an_answer_over_the_limit_is_refused() {
    let limits = WasmLimits {
        output_bytes: 1,
        ..small()
    };
    let failure = Sandbox::new()
        .run(&module(""), "run", &json!({}), &none(), &limits)
        .expect_err("too long");
    assert_eq!(failure, Failure::OutputTooLarge { len: 2, max: 1 });
}

#[test]
fn an_answer_pointing_outside_its_memory_is_refused() {
    let wild = bytes(
        r#"(module
            (memory (export "memory") 1)
            (func (export "alloc") (param i32) (result i32) (i32.const 1024))
            (func (export "run") (param i32 i32) (result i64)
              (i64.or (i64.shl (i64.const 4000000000) (i64.const 32)) (i64.const 8))))"#,
    );
    assert!(matches!(run(&wild), Err(Failure::Convention(_))));
}

#[test]
fn an_answer_that_is_not_json_is_refused() {
    let text = bytes(
        r#"(module
            (memory (export "memory") 1)
            (data (i32.const 2000) "nope")
            (func (export "alloc") (param i32) (result i32) (i32.const 1024))
            (func (export "run") (param i32 i32) (result i64)
              (i64.or (i64.shl (i64.const 2000) (i64.const 32)) (i64.const 4))))"#,
    );
    assert!(matches!(run(&text), Err(Failure::BadAnswer(_))));
}

#[test]
fn a_missing_export_is_named() {
    let failure = Sandbox::new()
        .run(&module(""), "other", &json!({}), &none(), &small())
        .expect_err("no such export");
    assert!(matches!(failure, Failure::Convention(text) if text.contains("other")));
}

#[test]
fn two_calls_of_one_module_do_not_share_memory() {
    let counting = bytes(
        r#"(module
            (memory (export "memory") 1)
            (data (i32.const 2000) "0")
            (func (export "alloc") (param i32) (result i32) (i32.const 1024))
            (func (export "run") (param i32 i32) (result i64)
              ;; Counts how often this instance has run, in the digit it answers with.
              (i32.store8 (i32.const 2000) (i32.add (i32.load8_u (i32.const 2000)) (i32.const 1)))
              (i64.or (i64.shl (i64.const 2000) (i64.const 32)) (i64.const 1))))"#,
    );
    let sandbox = Sandbox::new();
    for _ in 0..2 {
        let done = sandbox
            .run(&counting, "run", &json!({}), &none(), &small())
            .expect("runs");
        assert_eq!(done.value, json!(1));
    }
}
