//! B1 of docs/AGENT-PLAN.md §8, the hook part: what the scrubber and the length limit add to one tool result.
//!
//!     cargo bench -p agent-runtime --bench hooks

#![allow(clippy::expect_used)]

use std::sync::Arc;

use agent_core::{CallId, ToolCall, ToolName};
use agent_ports::ToolOutput;
use agent_runtime::hooks::{Hooks, LengthLimit, Scrubber};
use divan::black_box;
use serde_json::{Value, json};

#[global_allocator]
static ALLOC: divan::AllocProfiler = divan::AllocProfiler::system();

fn main() {
    divan::main();
}

fn call() -> ToolCall {
    ToolCall {
        id: CallId::new("c1").expect("id"),
        tool: ToolName::new("site.search").expect("tool"),
        args: json!({}),
    }
}

/// A search result of the size a real one has: ten hits with a title, a slug and a summary of a few lines.
fn result() -> Value {
    let hits: Vec<Value> = (0..10)
        .map(|n| {
            json!({
                "title": format!("Writing a lock-free queue from scratch, part {n}"),
                "slug": format!("lock-free-queue-{n}"),
                "summary": "A walk through the memory orderings a single-producer queue needs and the ones it does not, with a benchmark at each step.",
            })
        })
        .collect();
    json!({ "hits": hits })
}

fn hooks() -> Hooks {
    Hooks::new()
        .with(Arc::new(Scrubber::new([
            "sk-live-1234567890abcdef".to_owned(),
            "ghp_abcdefghijklmnop".to_owned(),
        ])))
        .with(Arc::new(LengthLimit { max_chars: 20_000 }))
}

/// Both built-in hooks over a ten-hit result with nothing to mask: the common case.
#[divan::bench]
fn scrubber_and_length_limit_on_a_clean_result(bencher: divan::Bencher) {
    let hooks = hooks();
    let call = call();
    bencher
        .with_inputs(|| ToolOutput::content(result()))
        .bench_local_values(|output| black_box(hooks.after_tool(&call, output)));
}

/// The same, with a secret in the result that has to be masked.
#[divan::bench]
fn scrubber_masking_a_secret(bencher: divan::Bencher) {
    let hooks = hooks();
    let call = call();
    bencher
        .with_inputs(|| {
            let mut value = result();
            value["hits"][3]["summary"] = json!("The key was sk-live-1234567890abcdef in the log.");
            ToolOutput::content(value)
        })
        .bench_local_values(|output| black_box(hooks.after_tool(&call, output)));
}

/// No hooks registered: the cost of having the seam at all.
#[divan::bench]
fn no_hooks_registered(bencher: divan::Bencher) {
    let hooks = Hooks::new();
    let call = call();
    bencher
        .with_inputs(|| ToolOutput::content(result()))
        .bench_local_values(|output| black_box(hooks.after_tool(&call, output)));
}
