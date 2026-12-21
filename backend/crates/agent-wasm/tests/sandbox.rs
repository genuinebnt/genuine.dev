//! The sandbox as a host meets it: a contract with a `wasm` tool is read, checked and assembled, and the tool is called.
//! Modules are written in WebAssembly text and compiled here, so what each one does is on the page.

#![allow(clippy::expect_used)]

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use agent_core::{EffectClass, ToolErrorClass};
use agent_domain::{
    AudienceCaps, Dispatch, Domain, DomainContract, Files, HostBindings, PathGrant, Quota, Request,
    Response, WasmHost, module_sha256,
};
use agent_ports::{BoxFuture, CancellationToken, Tool, ToolContext, ToolError, ToolOutput};
use agent_spec::Tier;
use agent_wasm::WasmiRuntime;
use serde_json::{Value, json};

/// Files kept in memory, one of them a module.
struct Folder(BTreeMap<String, Vec<u8>>);

impl Files for Folder {
    fn read(&self, path: &str) -> Result<String, String> {
        String::from_utf8(self.read_bytes(path)?).map_err(|error| error.to_string())
    }

    fn read_bytes(&self, path: &str) -> Result<Vec<u8>, String> {
        self.0
            .get(path)
            .cloned()
            .ok_or_else(|| format!("no file `{path}`"))
    }

    fn list(&self, _folder: &str) -> Result<Vec<String>, String> {
        Ok(Vec::new())
    }
}

/// Answers every request with what it asked for, and remembers who asked.
#[derive(Default)]
struct Spy(Mutex<Vec<Request>>);

impl Dispatch for Spy {
    fn send(&self, request: Request) -> BoxFuture<'_, Result<Response, String>> {
        Box::pin(async move {
            let body = json!({ "path": request.path, "audience": request.audience });
            self.0.lock().expect("lock").push(request);
            Ok(Response { status: 200, body })
        })
    }
}

fn host(spy: Arc<Spy>) -> HostBindings {
    let caps = AudienceCaps {
        max_tier: Tier::T1,
        max_effect: EffectClass::Propose,
        limits: agent_core::Limits::default(),
        quota: Quota::default(),
    };
    let mut host = HostBindings::new(spy, [("admin".to_owned(), caps)].into());
    host.reads = vec![PathGrant::under("/notes", ["admin"])];
    host.max_effect = EffectClass::Propose;
    host.wasm = Some(WasmHost {
        runtime: Arc::new(WasmiRuntime::new()),
        audiences: BTreeSet::from(["admin".to_owned()]),
    });
    host
}

/// Memory, a bump allocator and the calling convention's `alloc`; the test adds `run` and anything else.
fn module(body: &str) -> Vec<u8> {
    // The text format wants imports before any function; the tests write them wherever they read best.
    let (imports, body): (Vec<&str>, Vec<&str>) = body
        .lines()
        .partition(|line| line.trim_start().starts_with("(import"));
    let (imports, body) = (imports.join("\n"), body.join("\n"));
    wat::parse_str(format!(
        r#"(module
            {imports}
            (memory (export "memory") 1)
            (global $heap (mut i32) (i32.const 1024))
            (func (export "alloc") (param $len i32) (result i32)
                (local $at i32)
                (local.set $at (global.get $heap))
                (global.set $heap (i32.add (local.get $at) (local.get $len)))
                (local.get $at))
            {body})"#
    ))
    .expect("valid text")
}

const ECHO: &str = r#"(func (export "run") (param $ptr i32) (param $len i32) (result i64)
    (i64.or (i64.shl (i64.extend_i32_u (local.get $ptr)) (i64.const 32)) (i64.extend_i32_u (local.get $len))))"#;

const SPIN: &str = r#"(func (export "run") (param i32 i32) (result i64) (loop $forever (br $forever)) (i64.const 0))"#;

const READ_NOTE: &str =
    r#"(import "host" "read_note" (func $read_note (param i32 i32 i32 i32) (result i32)))"#;

/// Forwards its arguments to `read_note` and answers with what the host said.
const FORWARD: &str = r#"(func (export "run") (param $ptr i32) (param $len i32) (result i64)
    (local $n i32)
    (local.set $n (call $read_note (local.get $ptr) (local.get $len) (i32.const 4096) (i32.const 1024)))
    (if (i32.lt_s (local.get $n) (i32.const 0)) (then unreachable))
    (i64.or (i64.shl (i64.const 4096) (i64.const 32)) (i64.extend_i32_u (local.get $n))))"#;

fn contract(file: &[u8], imports: Value, limits: Value, timeout_ms: u32, cap: u32) -> Value {
    json!({
        "format": "agent-domain/1.3", "domain": "calc", "version": 1, "description": "Sandboxed tools",
        "tools": [{
            "name": "calc.run", "description": "Runs a module", "tier": "T0", "effect": "read", "audiences": ["admin"],
            "input_schema": { "type": "object", "properties": { "id": { "type": "string" } } },
            "timeout_ms": timeout_ms, "output_cap_bytes": cap,
            "bind": { "kind": "wasm", "module": "m.wasm", "sha256": module_sha256(file), "imports": imports, "limits": limits }
        }]
    })
}

fn assemble(contract: &Value, file: Vec<u8>, host: &HostBindings) -> Result<Domain, Vec<String>> {
    let folder = Folder([("m.wasm".to_owned(), file)].into());
    DomainContract::load(&contract.to_string(), &folder)
        .and_then(|loaded| loaded.assemble(host))
        .map_err(|error| error.problems)
}

fn tool(file: Vec<u8>, imports: Value, limits: Value) -> (Arc<dyn Tool>, Arc<Spy>) {
    tool_with(file, imports, limits, 5_000, 4_096)
}

fn tool_with(
    file: Vec<u8>,
    imports: Value,
    limits: Value,
    timeout_ms: u32,
    cap: u32,
) -> (Arc<dyn Tool>, Arc<Spy>) {
    let spy = Arc::new(Spy::default());
    let value = contract(&file, imports, limits, timeout_ms, cap);
    let domain = assemble(&value, file, &host(spy.clone())).expect("assembles");
    (domain.tools_for("admin")[0].clone(), spy)
}

fn context() -> ToolContext {
    ToolContext::detached(
        agent_core::RunId(uuid::Uuid::nil()),
        agent_core::CallId::new("c1").expect("id"),
        String::new(),
    )
}

async fn call(tool: &Arc<dyn Tool>, args: Value) -> Result<ToolOutput, ToolError> {
    tool.call(context(), args).await
}

fn read_note_import() -> Value {
    json!([{ "name": "read_note", "verb": "read", "path": "/notes/{id}" }])
}

#[tokio::test]
async fn a_module_gets_the_arguments_and_its_json_answer_comes_back() {
    let (tool, _) = tool(module(ECHO), json!([]), json!({}));
    let output = call(&tool, json!({ "id": "7", "text": "héllo" }))
        .await
        .expect("answers");
    assert_eq!(output.content, json!({ "id": "7", "text": "héllo" }));
}

#[tokio::test]
async fn a_declared_import_reaches_the_host_route_with_the_callers_audience() {
    let body = format!("{READ_NOTE}\n{FORWARD}");
    let (tool, spy) = tool(module(&body), read_note_import(), json!({}));
    let output = call(&tool, json!({ "id": "7" })).await.expect("answers");
    assert_eq!(
        output.content,
        json!({ "path": "/notes/7", "audience": "admin" })
    );
    let seen = spy.0.lock().expect("lock");
    assert_eq!(seen.len(), 1);
    assert_eq!(seen[0].audience, "admin");
}

#[tokio::test]
async fn out_of_fuel_is_a_clean_refusal_and_the_next_call_starts_fresh() {
    let (tool, _) = tool(module(SPIN), json!([]), json!({ "fuel": 50_000 }));
    for _ in 0..2 {
        let error = call(&tool, json!({})).await.expect_err("runs out");
        assert_eq!(error.class, ToolErrorClass::TooLarge);
        assert!(
            error.message.contains("ran out of fuel"),
            "{}",
            error.message
        );
    }
}

#[tokio::test]
async fn a_module_that_never_ends_is_stopped_at_the_tools_time_limit() {
    let (tool, _) = tool_with(
        module(SPIN),
        json!([]),
        json!({ "fuel": 1_000_000_000 }),
        150,
        4_096,
    );
    let started = Instant::now();
    let error = call(&tool, json!({})).await.expect_err("times out");
    assert_eq!(error.class, ToolErrorClass::Timeout);
    assert!(
        started.elapsed() < Duration::from_secs(3),
        "{:?}",
        started.elapsed()
    );
}

#[tokio::test]
async fn a_run_that_is_cancelled_stops_the_module() {
    let (tool, _) = tool(module(SPIN), json!([]), json!({ "fuel": 1_000_000_000 }));
    let mut context = context();
    context.cancel = CancellationToken::new();
    context.cancel.cancel();
    let error = tool.call(context, json!({})).await.expect_err("stopped");
    assert_eq!(error.class, ToolErrorClass::Unavailable);
}

#[tokio::test]
async fn memory_cannot_grow_past_the_limit() {
    // Succeeds only if the host refuses the growth (grow answers -1); otherwise the module traps.
    let body = r#"(func (export "run") (param i32 i32) (result i64)
            (if (i32.ne (memory.grow (i32.const 100)) (i32.const -1)) (then unreachable))
            (i64.const 0))"#;
    let (tool, _) = tool(module(body), json!([]), json!({ "memory_pages": 4 }));
    let error = call(&tool, json!({}))
        .await
        .expect_err("empty answer is not JSON");
    assert!(
        error.message.contains("not JSON"),
        "growth was allowed: {}",
        error.message
    );
}

#[tokio::test]
async fn a_trap_fails_only_that_call() {
    let (tool, _) = tool(
        module(r#"(func (export "run") (param i32 i32) (result i64) unreachable)"#),
        json!([]),
        json!({}),
    );
    let error = call(&tool, json!({})).await.expect_err("traps");
    assert_eq!(error.class, ToolErrorClass::Failed);
    assert!(error.message.contains("unreachable"), "{}", error.message);
}

#[tokio::test]
async fn an_answer_over_the_cap_is_cut_and_marked() {
    let body = format!(
        r#"(data (i32.const 2048) "{}")
        (func (export "run") (param i32 i32) (result i64) (i64.or (i64.shl (i64.const 2048) (i64.const 32)) (i64.const 100)))"#,
        "a".repeat(100)
    );
    let (tool, _) = tool_with(module(&body), json!([]), json!({}), 5_000, 40);
    let output = call(&tool, json!({})).await.expect("answers");
    assert_eq!(output.content["truncated"], json!(true));
    let size = serde_json::to_vec(&output.content).expect("json").len();
    assert!(size <= 40, "{size} bytes");
    assert!(
        output.content["text"]
            .as_str()
            .expect("text")
            .starts_with("aaaa")
    );
}

#[tokio::test]
async fn a_module_cannot_name_memory_it_does_not_have() {
    // The host must refuse to write its answer outside the module's memory (-1) and to read the arguments from there.
    let body = format!(
        r#"{READ_NOTE}
        (func (export "run") (param i32 i32) (result i64)
            (if (i32.ne (call $read_note (i32.const 0) (i32.const 2) (i32.const 2147483000) (i32.const 64)) (i32.const -1)) (then unreachable))
            (if (i32.ne (call $read_note (i32.const 2147483000) (i32.const 64) (i32.const 4096) (i32.const 64)) (i32.const -1)) (then unreachable))
            (if (i32.ne (call $read_note (i32.const 0) (i32.const -5) (i32.const 4096) (i32.const 64)) (i32.const -1)) (then unreachable))
            (i64.or (i64.shl (i64.const 0) (i64.const 32)) (i64.const 0)))"#
    );
    let (tool, spy) = tool(module(&body), read_note_import(), json!({}));
    // An empty answer is "not JSON", which is how this test knows the module got to its end without trapping.
    let error = call(&tool, json!({})).await.expect_err("empty answer");
    assert!(error.message.contains("not JSON"), "{}", error.message);
    assert!(
        spy.0.lock().expect("lock").is_empty(),
        "nothing reached the host"
    );
}

#[tokio::test]
async fn an_answer_too_big_for_the_modules_buffer_and_too_many_calls_are_told_apart() {
    let body = format!(
        r#"{READ_NOTE}
        (data (i32.const 3000) "{{\"id\":\"1\"}}")
        (func (export "run") (param i32 i32) (result i64)
            ;; the answer needs more than 4 bytes: -2
            (if (i32.ne (call $read_note (i32.const 3000) (i32.const 10) (i32.const 4096) (i32.const 4)) (i32.const -2)) (then unreachable))
            ;; the second call is the last the limit allows, and works
            (if (i32.lt_s (call $read_note (i32.const 3000) (i32.const 10) (i32.const 4096) (i32.const 1024)) (i32.const 0)) (then unreachable))
            ;; the third is over the limit: -3
            (if (i32.ne (call $read_note (i32.const 3000) (i32.const 10) (i32.const 4096) (i32.const 1024)) (i32.const -3)) (then unreachable))
            (i64.or (i64.shl (i64.const 3000) (i64.const 32)) (i64.const 10)))"#
    );
    let (tool, _) = tool(
        module(&body),
        read_note_import(),
        json!({ "host_calls": 2 }),
    );
    let output = call(&tool, json!({})).await.expect("answers");
    assert_eq!(output.content, json!({ "id": "1" }));
}

#[tokio::test]
async fn a_module_that_answers_something_other_than_json_is_a_failed_call() {
    let body = r#"(data (i32.const 2048) "not json")
        (func (export "run") (param i32 i32) (result i64) (i64.or (i64.shl (i64.const 2048) (i64.const 32)) (i64.const 8)))"#;
    let (tool, _) = tool(module(body), json!([]), json!({}));
    let error = call(&tool, json!({})).await.expect_err("not json");
    assert_eq!(error.class, ToolErrorClass::Failed);
}

fn refusal(file: Vec<u8>, imports: Value, limits: Value) -> Vec<String> {
    let value = contract(&file, imports, limits, 5_000, 4_096);
    assemble(&value, file, &host(Arc::default()))
        .err()
        .expect("refused")
}

#[test]
fn a_module_importing_a_function_the_contract_did_not_declare_is_refused_at_load() {
    let body = format!(
        r#"(import "host" "read_secret" (func $secret (param i32 i32 i32 i32) (result i32)))
        (import "env" "fetch" (func $fetch (param i32) (result i32)))
        {ECHO}"#
    );
    let problems = refusal(module(&body), read_note_import(), json!({}));
    let all = problems.join("\n");
    assert!(
        all.contains("imports `host.read_secret`, which the contract does not declare"),
        "{all}"
    );
    assert!(
        all.contains("imports `env.fetch`, which the contract does not declare"),
        "{all}"
    );
}

#[test]
fn a_declared_import_of_the_wrong_type_is_refused() {
    let body = format!(
        r#"(import "host" "read_note" (func $read_note (param i32) (result i32)))
        {ECHO}"#
    );
    let problems = refusal(module(&body), read_note_import(), json!({}));
    assert!(
        problems.join("\n").contains("type other than"),
        "{problems:?}"
    );
}

#[test]
fn a_module_that_imports_its_memory_or_runs_code_at_start_is_refused() {
    let imported_memory = wat::parse_str(format!(
        r#"(module (import "host" "memory" (memory 1)) (func (export "alloc") (param i32) (result i32) (i32.const 0)) {ECHO})"#
    ))
    .expect("valid");
    assert!(!refusal(imported_memory, json!([]), json!({})).is_empty());
    let with_start = module(&format!(r#"(func $start) (start $start) {ECHO}"#));
    assert!(!refusal(with_start, json!([]), json!({})).is_empty());
}

#[test]
fn a_module_that_starts_with_more_memory_than_its_limit_is_refused() {
    let big = wat::parse_str(format!(
        r#"(module (memory (export "memory") 20) (func (export "alloc") (param i32) (result i32) (i32.const 0)) {ECHO})"#
    ))
    .expect("valid");
    let problems = refusal(big, json!([]), json!({ "memory_pages": 16 }));
    assert!(
        problems.join("\n").contains("cannot be started"),
        "{problems:?}"
    );
}

#[test]
fn bytes_that_are_not_a_module_and_a_module_missing_its_exports_are_refused() {
    let problems = refusal(b"definitely not wasm".to_vec(), json!([]), json!({}));
    assert!(
        problems.join("\n").contains("not a valid module"),
        "{problems:?}"
    );
    let no_run = wat::parse_str(r#"(module (memory (export "memory") 1) (func (export "alloc") (param i32) (result i32) (i32.const 0)))"#)
        .expect("valid");
    let problems = refusal(no_run, json!([]), json!({}));
    assert!(problems.join("\n").contains("`run"), "{problems:?}");
}

#[test]
fn a_module_that_changed_after_it_was_pinned_is_refused() {
    let reviewed = module(ECHO);
    let value = contract(&reviewed, json!([]), json!({}), 5_000, 4_096);
    let swapped = module(SPIN);
    let problems = assemble(&value, swapped, &host(Arc::default()))
        .err()
        .expect("refused");
    assert!(problems.join("\n").contains("hashes to"), "{problems:?}");
}
