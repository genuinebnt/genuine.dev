//! The example contract end to end: pinned bytes, declared tests, a tool call through the dispatch port, and every way the
//! pin and the host's grants can refuse.

#![allow(clippy::expect_used)]

use std::path::PathBuf;
use std::sync::Arc;

use agent_core::EffectClass;
use agent_domain::{
    AudienceCaps, Dispatch, DomainContract, HostBindings, Request, Target, WasmHost, WasmLimits,
};
use agent_spec::Tier;
use agent_wasm::{ModuleStore, Modules, StoreError, verify};
use serde_json::json;

const CONTRACT: &str = include_str!("../examples/sum-numbers/domain.json");

fn folder() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("examples/sum-numbers")
}

fn modules() -> Arc<Modules> {
    Arc::new(Modules::new(ModuleStore::new(folder())))
}

fn host(modules: Arc<Modules>) -> HostBindings {
    let caps = |max_tier, max_effect| AudienceCaps {
        max_tier,
        max_effect,
        limits: agent_core::Limits::default(),
        quota: agent_domain::Quota::default(),
    };
    let mut host = HostBindings::new(
        modules,
        [
            ("admin".to_owned(), caps(Tier::T2, EffectClass::Propose)),
            ("guest".to_owned(), caps(Tier::T0, EffectClass::Read)),
        ]
        .into(),
    );
    host.max_effect = EffectClass::Propose;
    host.wasm = WasmHost {
        audiences: ["admin".to_owned()].into(),
        capabilities: [("log".to_owned(), ["admin".to_owned()].into())].into(),
        ceiling: WasmLimits::default(),
    };
    host
}

fn contract() -> DomainContract {
    DomainContract::from_json(CONTRACT).expect("the example contract reads")
}

fn context() -> agent_ports::ToolContext {
    agent_ports::ToolContext::detached(
        agent_core::RunId(uuid::Uuid::nil()),
        agent_core::CallId::new("c1").expect("id"),
        String::new(),
    )
}

#[tokio::test]
async fn the_example_tool_runs_in_the_sandbox_through_the_contract() {
    let domain = contract().assemble(&host(modules())).expect("accepted");
    let tool = domain
        .tools_for("admin")
        .iter()
        .find(|tool| tool.descriptor().name.as_str() == "calc.sum_numbers")
        .expect("the owner has the tool");
    let answer = tool
        .call(context(), json!({ "numbers": [10, 20, 12] }))
        .await
        .expect("answers");
    assert_eq!(answer.content, json!({ "sum": 42 }));
    assert!(
        !answer.outside_text,
        "a pinned module's answer is the owner's own code's data"
    );
}

#[tokio::test]
async fn a_visitor_never_has_the_tool() {
    let domain = contract().assemble(&host(modules())).expect("accepted");
    assert!(domain.tools_for("guest").is_empty());
}

#[tokio::test]
async fn a_tool_that_overruns_its_fuel_reports_a_timeout() {
    let mut contract = contract();
    contract.modules[0].limits.fuel = 50;
    let domain = contract.assemble(&host(modules())).expect("accepted");
    let tool = &domain.tools_for("admin")[0];
    let error = tool
        .call(context(), json!({ "numbers": [1, 2, 3] }))
        .await
        .expect_err("out of fuel");
    assert_eq!(error.class, agent_core::ToolErrorClass::Timeout);
}

#[test]
fn the_declared_tests_pass_against_the_pinned_bytes() {
    let contract = contract();
    assert_eq!(verify(&modules(), &contract.modules[0]), Vec::new());
}

#[test]
fn a_wrong_expectation_fails_verification_and_says_which_test() {
    let mut contract = contract();
    contract.modules[0].tests[0].expect = json!({ "sum": 13 });
    let failures = verify(&modules(), &contract.modules[0]);
    assert_eq!(failures.len(), 1);
    assert_eq!(failures[0].test, "adds a short list");
}

#[test]
fn a_module_with_no_tests_is_not_offered() {
    let mut contract = contract();
    contract.modules[0].tests.clear();
    let failures = verify(&modules(), &contract.modules[0]);
    assert_eq!(failures.len(), 1);
    assert!(failures[0].problem.contains("no tests"));
}

#[test]
fn a_file_whose_bytes_do_not_match_the_pin_is_never_run() {
    let scratch = tempdir("swapped");
    let pinned = "a".repeat(64);
    std::fs::write(scratch.join(format!("{pinned}.wasm")), b"\0asm\x01\0\0\0").expect("write");
    let error = ModuleStore::new(&scratch)
        .load(&pinned)
        .expect_err("swapped");
    assert!(matches!(error, StoreError::Mismatch { .. }));
}

#[test]
fn a_hash_that_could_name_another_path_is_refused() {
    for hash in ["../../etc/passwd", "ABCDEF", &"g".repeat(64), ""] {
        assert!(matches!(
            ModuleStore::new(folder()).load(hash),
            Err(StoreError::BadHash(_))
        ));
    }
    assert!(matches!(
        ModuleStore::new(folder()).load(&"0".repeat(64)),
        Err(StoreError::Missing(_))
    ));
}

#[tokio::test]
async fn the_port_runs_modules_only() {
    let request = Request {
        audience: "admin".into(),
        target: Target::Host,
        verb: agent_domain::Verb::Read,
        path: "/notes".into(),
        query: Vec::new(),
        body: None,
    };
    assert!(modules().send(request).await.is_err());
}

// What the host's grants refuse at load.

fn problems(change: impl FnOnce(&mut DomainContract, &mut HostBindings)) -> Vec<String> {
    let mut contract = contract();
    let mut host = host(modules());
    change(&mut contract, &mut host);
    match contract.assemble(&host) {
        Ok(_) => Vec::new(),
        Err(error) => error.problems,
    }
}

fn mentions(found: &[String], text: &str) -> bool {
    found.iter().any(|problem| problem.contains(text))
}

#[test]
fn a_host_with_no_sandbox_refuses_a_contract_with_modules() {
    let found = problems(|_, host| host.wasm = WasmHost::default());
    assert!(
        mentions(&found, "runs no sandboxed modules for `admin`"),
        "{found:?}"
    );
}

#[test]
fn a_module_cannot_be_given_to_visitors() {
    let found = problems(|contract, _| {
        contract.modules[0].audiences = vec!["guest".into()];
        contract.tools[0].audiences = vec!["guest".into()];
    });
    assert!(
        mentions(&found, "runs no sandboxed modules for `guest`"),
        "{found:?}"
    );
}

#[test]
fn a_tool_cannot_reach_a_module_for_an_audience_the_module_does_not_serve() {
    let found = problems(|contract, _| contract.tools[0].audiences.push("guest".into()));
    assert!(mentions(&found, "does not serve"), "{found:?}");
}

#[test]
fn a_module_cannot_ask_for_a_function_the_host_does_not_give() {
    let found = problems(|contract, _| contract.modules[0].capabilities = vec!["fetch".into()]);
    assert!(mentions(&found, "no function `fetch`"), "{found:?}");
}

#[test]
fn a_module_cannot_ask_for_more_than_the_hosts_ceiling() {
    let found = problems(|contract, _| contract.modules[0].limits.fuel = 1_000_000_000);
    assert!(mentions(&found, "above the host's"), "{found:?}");
    let found = problems(|contract, _| contract.modules[0].limits.memory_kib = 0);
    assert!(mentions(&found, "above zero"), "{found:?}");
}

#[test]
fn a_sandboxed_tool_can_only_read() {
    let found = problems(|contract, _| contract.tools[0].effect = EffectClass::Propose);
    assert!(mentions(&found, "can only read"), "{found:?}");
}

#[test]
fn a_tool_that_names_no_module_or_a_bad_pin_is_refused() {
    let found = problems(|contract, _| contract.modules.clear());
    assert!(
        mentions(&found, "no usable module `sum_numbers`"),
        "{found:?}"
    );
    let found = problems(|contract, _| contract.modules[0].sha256 = "ABC".into());
    assert!(mentions(&found, "64 lower-case hex"), "{found:?}");
}

#[test]
fn changing_a_pin_shows_in_a_reload_as_a_changed_tool() {
    let live = contract().assemble(&host(modules())).expect("accepted");
    let mut next = contract();
    next.version = 2;
    next.modules[0].sha256 = "b".repeat(64);
    let next = next.assemble(&host(modules())).expect("accepted");
    let diff = next.diff(&live);
    assert_eq!(diff.tools.changed, vec!["calc.sum_numbers".to_owned()]);
}

fn tempdir(name: &str) -> PathBuf {
    let path = std::env::temp_dir().join(format!("agent-wasm-{name}-{}", std::process::id()));
    std::fs::create_dir_all(&path).expect("mkdir");
    path
}
