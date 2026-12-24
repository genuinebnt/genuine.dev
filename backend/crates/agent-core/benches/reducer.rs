//! B1 of docs/AGENT-PLAN.md §8: what the harness itself costs per step, without any IO.
//!
//!     cargo bench -p agent-core --bench reducer
//!
//! The budget is at most 1 ms per step at the 95th percentile (§8.1); the numbers below are in nanoseconds to
//! microseconds, so the budget has room to spare, and a regression shows long before it matters.

#![allow(clippy::expect_used)]

use agent_core::stop::Limits;
use agent_core::tool::testing::descriptor;
use agent_core::{
    CallId, Config, DetectorConfig, EffectClass, Event, Policy, PolicyInput, Registry, RoleId,
    RolePolicy, Run, RunId, Site, ToolCall, ToolName, ToolOutcome, Usage, fold, step,
};
use divan::black_box;
use serde_json::json;
use uuid::Uuid;

// Counts allocations per iteration next to the time, so a step that starts allocating more shows up (plan §57.2).
#[global_allocator]
static ALLOC: divan::AllocProfiler = divan::AllocProfiler::system();

fn main() {
    divan::main();
}

fn config() -> Config {
    let names = ["site.search", "site.list_recent", "site.read"];
    let registry = Registry::build(
        names
            .iter()
            .map(|name| descriptor(name, EffectClass::Read, Site::Server)),
        &["publish", "delete"],
    )
    .expect("registry");
    let role = RoleId::new("assistant").expect("role");
    Config {
        role: role.clone(),
        limits: Limits::default(),
        policy: Policy::new().with_role(
            role,
            RolePolicy {
                allowed_tools: names
                    .iter()
                    .map(|n| ToolName::new(*n).expect("name"))
                    .collect(),
                allowed_effects: [EffectClass::Read].into(),
            },
        ),
        registry,
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    }
}

fn call(id: &str, tool: &str) -> ToolCall {
    ToolCall {
        id: CallId::new(id).expect("id"),
        tool: ToolName::new(tool).expect("tool"),
        args: json!({ "query": format!("lock-free {id}") }),
    }
}

/// A typical run: three parallel reads, then a second step with one read, then the answer.
fn typical_run() -> Vec<Event> {
    let ok = |id: &str, hash: u64| Event::ToolResult {
        now_ms: 20,
        call: CallId::new(id).expect("id"),
        outcome: ToolOutcome::Ok {
            result_hash: hash,
            new_artifact: false,
            proposal_range: None,
            outside_text: false,
            spent: Default::default(),
        },
    };
    vec![
        Event::Start {
            now_ms: 0,
            outside_text: false,
        },
        Event::ModelFinished {
            now_ms: 10,
            usage: Usage::default(),
            calls: vec![
                call("c1", "site.search"),
                call("c2", "site.list_recent"),
                call("c3", "site.read"),
            ],
            attempts: 0,
            unmade_change: false,
        },
        ok("c1", 1),
        ok("c2", 2),
        ok("c3", 3),
        Event::ModelFinished {
            now_ms: 30,
            usage: Usage::default(),
            calls: vec![call("c4", "site.read")],
            attempts: 0,
            unmade_change: false,
        },
        ok("c4", 4),
        Event::ModelFinished {
            now_ms: 40,
            usage: Usage::default(),
            calls: vec![],
            attempts: 0,
            unmade_change: false,
        },
    ]
}

/// The whole typical run through the state machine: eight events, three model steps, four tool calls.
#[divan::bench]
fn a_typical_run_through_the_reducer(bencher: divan::Bencher) {
    let config = config();
    let events = typical_run();
    bencher.bench_local(|| {
        let run = Run::new(RunId(Uuid::nil()));
        black_box(fold(run, black_box(&events), &config).expect("folds"))
    });
}

/// One event: the model asking for three tools at once, which includes authorising each.
#[divan::bench]
fn one_model_step_with_three_tool_calls(bencher: divan::Bencher) {
    let config = config();
    let events = typical_run();
    let started = step(Run::new(RunId(Uuid::nil())), events[0].clone(), &config)
        .expect("start")
        .run;
    bencher
        .with_inputs(|| (started.clone(), events[1].clone()))
        .bench_local_values(|(run, event)| black_box(step(run, event, &config).expect("steps")));
}

/// The policy check on its own: the call every tool request goes through.
#[divan::bench]
fn authorising_one_tool_call(bencher: divan::Bencher) {
    let config = config();
    let role = RoleId::new("assistant").expect("role");
    let tool = config
        .registry
        .get(&ToolName::new("site.search").expect("name"))
        .expect("registered")
        .clone();
    bencher.bench_local(|| {
        black_box(config.policy.authorize(&PolicyInput {
            role: &role,
            tool: Some(&tool),
            untrusted_context: false,
            budget_left: true,
            run_active: true,
        }))
    });
}
