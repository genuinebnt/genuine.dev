//! B17 of docs/AGENT-PLAN.md §66: what a data-driven tool costs next to a coded one, and what loading a contract costs.
//!
//!     cargo bench -p agent-domain --bench contract

#![allow(clippy::expect_used)]

use std::sync::Arc;

use agent_core::{CallId, EffectClass};
use agent_domain::{AudienceCaps, Dispatch, DomainContract, HostBindings, Request, Response};
use agent_ports::{BoxFuture, ToolContext};
use agent_spec::Tier;
use divan::black_box;
use serde_json::{Value, json};

#[global_allocator]
static ALLOC: divan::AllocProfiler = divan::AllocProfiler::system();

fn main() {
    divan::main();
}

struct Fixed;

impl Dispatch for Fixed {
    fn send(&self, _request: Request) -> BoxFuture<'_, Result<Response, String>> {
        Box::pin(async {
            Ok(Response {
                status: 200,
                body: json!({ "text": "milk, eggs, bread" }),
            })
        })
    }
}

fn host() -> HostBindings {
    let caps = AudienceCaps {
        max_tier: Tier::T1,
        max_effect: EffectClass::Propose,
        limits: agent_core::Limits::default(),
        quota: agent_domain::Quota::default(),
    };
    let mut host = HostBindings::new(Arc::new(Fixed), [("admin".to_owned(), caps)].into());
    host.reads = vec![agent_domain::PathGrant::under("/notes", ["admin"])];
    host.max_effect = EffectClass::Propose;
    host
}

fn contract_with(tools: usize) -> String {
    let tools: Vec<Value> = (0..tools)
        .map(|n| {
            json!({
                "name": format!("notes.read_{n}"), "description": "Read one note", "tier": "T0", "effect": "read",
                "audiences": ["admin"],
                "input_schema": { "type": "object", "properties": { "id": { "type": "string" } }, "required": ["id"] },
                "bind": { "kind": "endpoint", "verb": "read", "path": "/notes/{id}" }
            })
        })
        .collect();
    json!({
        "format": "agent-domain/1", "domain": "notes", "version": 1, "description": "Notes",
        "tools": tools
    })
    .to_string()
}

#[divan::bench(args = [3, 100])]
fn load_and_assemble(bencher: divan::Bencher, tools: usize) {
    let text = contract_with(tools);
    let host = host();
    bencher.bench_local(|| {
        let contract = DomainContract::from_json(black_box(&text)).expect("reads");
        contract.assemble(&host).expect("assembles")
    });
}

#[divan::bench]
fn one_tool_call_through_the_dispatch_port(bencher: divan::Bencher) {
    let domain = DomainContract::from_json(&contract_with(1))
        .and_then(|contract| contract.assemble(&host()))
        .expect("assembles");
    let tool = domain.tools_for("admin")[0].clone();
    let runtime = tokio::runtime::Builder::new_current_thread()
        .build()
        .expect("runtime");
    bencher.bench_local(|| {
        runtime
            .block_on(tool.call(
                ToolContext {
                    run: agent_core::RunId(uuid::Uuid::nil()),
                    call: CallId::new("c1").expect("id"),
                    idempotency_key: String::new(),
                },
                black_box(json!({ "id": "groceries" })),
            ))
            .expect("answers")
    });
}

#[divan::bench]
fn one_cached_call(bencher: divan::Bencher) {
    let mut value: Value = serde_json::from_str(&contract_with(1)).expect("json");
    value["tools"][0]["cache"] = json!({ "ttl_seconds": 3600 });
    let domain = DomainContract::from_json(&value.to_string())
        .and_then(|contract| contract.assemble(&host()))
        .expect("assembles");
    let tool = domain.tools_for("admin")[0].clone();
    let runtime = tokio::runtime::Builder::new_current_thread()
        .build()
        .expect("runtime");
    let call = |tool: &Arc<dyn agent_ports::Tool>| {
        runtime
            .block_on(tool.call(
                ToolContext {
                    run: agent_core::RunId(uuid::Uuid::nil()),
                    call: CallId::new("c1").expect("id"),
                    idempotency_key: String::new(),
                },
                json!({ "id": "groceries" }),
            ))
            .expect("answers")
    };
    call(&tool);
    bencher.bench_local(|| call(black_box(&tool)));
}
