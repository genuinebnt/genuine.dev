//! B12, B14 and B15 of docs/AGENT-PLAN.md §37.6: does the owner's question start at once while background work is queued,
//! do the async workers stay free, and does the memory the runs hold stay inside its budget. A plain program, not a
//! statistical bench: each figure is a count or a worst case, and a figure past its gate ends the run with status 1.
//!
//!     cargo bench -p agent-runtime --bench capacity
//!
//! The tokio runtime has two workers, as on the production VM (2 vCPU, shared).

#![allow(clippy::expect_used, clippy::print_stdout, missing_docs)]

use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use agent_core::{
    Config, DetectorConfig, Limits, Message, Policy, Role, RoleId, RolePolicy, RunId, Usage,
};
use agent_ports::{BoxFuture, ChunkSink, ModelError, ModelPort, ModelRequest, ModelResponse};
use agent_runtime::capacity::{Capacity, Class, DecisionLog};
use agent_runtime::hub::Hub;
use agent_runtime::stall::StallMonitor;
use agent_runtime::{Runtime, Tools};
use agent_testkit::{FakeClock, InMemoryRunStore, ScriptedAdmission};
use uuid::Uuid;

/// What the plan allows: our own time before a request leaves, and the longest an async worker may stall.
const START_DELAY_BUDGET: Duration = Duration::from_millis(50);
const STALL_BUDGET: Duration = Duration::from_millis(1);

/// A model that takes `latency`, then streams `frames` chunks of 200 bytes.
struct Streaming {
    latency: Duration,
    frames: usize,
}

impl ModelPort for Streaming {
    fn complete<'a>(
        &'a self,
        _request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        Box::pin(async move {
            tokio::time::sleep(self.latency).await;
            let chunk = "x".repeat(200);
            for sent in 0..self.frames {
                sink.text(&chunk);
                // A provider's chunks arrive over the network, a few at a time; never all in one poll.
                if sent % 20 == 19 {
                    tokio::task::yield_now().await;
                }
            }
            Ok(ModelResponse {
                text: "ok".into(),
                calls: vec![],
                usage: Usage {
                    input_tokens: 1,
                    output_tokens: 1,
                    cost_micros: 1,
                    ..Usage::default()
                },
            })
        })
    }
}

type Rig = (
    Arc<Runtime<Streaming, Arc<InMemoryRunStore>, ScriptedAdmission, FakeClock>>,
    Config,
);

fn rig(latency: Duration, frames: usize) -> Rig {
    let tools = Tools::new(vec![], &[]).expect("tools");
    let role = RoleId::new("writer").expect("role");
    let config = Config {
        role: role.clone(),
        limits: Limits::default(),
        policy: Policy::new().with_role(
            role,
            RolePolicy {
                allowed_tools: Default::default(),
                allowed_effects: Default::default(),
            },
        ),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };
    let runtime = Runtime {
        model: Streaming { latency, frames },
        store: Arc::new(InMemoryRunStore::new()),
        admission: ScriptedAdmission::default(),
        clock: FakeClock::new(0),
        tools,
    };
    (Arc::new(runtime), config)
}

fn run_id(n: u128) -> RunId {
    RunId(Uuid::from_u128(n))
}

fn opening() -> Vec<Message> {
    vec![Message::text(Role::User, "hi")]
}

fn resident_kb() -> u64 {
    std::fs::read_to_string("/proc/self/statm")
        .ok()
        .and_then(|text| text.split_whitespace().nth(1)?.parse::<u64>().ok())
        .map_or(0, |pages| pages * 4)
}

/// The owner's hub as the app builds it: four slots, one kept for the owner's own questions.
fn owner_capacity() -> Capacity {
    Capacity {
        total: 4,
        per_class: [4, 3, 2, 1],
        reserved_for_interactive: 1,
        memory_bytes: 64 * 1024 * 1024,
    }
}

/// B12: 32 background launches are attempted against a hub whose slots they would otherwise fill, while 20 of the owner's
/// questions come one after another.
async fn scheduler_fairness(failures: &mut Vec<String>) {
    let hub = Hub::with_capacity(owner_capacity(), DecisionLog::new());
    let (slow, config) = rig(Duration::from_millis(400), 1);
    let (quick, _) = rig(Duration::from_millis(5), 1);
    let mut background_taken = 0;
    for n in 0..32 {
        let launched = hub.launch(
            Class::Background,
            slow.clone(),
            run_id(1 + n),
            opening(),
            config.clone(),
            |_| {},
        );
        background_taken += usize::from(launched.is_ok());
    }
    let mut interactive_refused = 0;
    for n in 0..20 {
        match hub.launch(
            Class::Interactive,
            quick.clone(),
            run_id(1_000 + n),
            opening(),
            config.clone(),
            |_| {},
        ) {
            Ok(mut watch) => while watch.next().await.is_some() {},
            Err(_) => interactive_refused += 1,
        }
    }
    let load = hub.load();
    let p99 = load.start_delay_p99[Class::Interactive.index()].unwrap_or_default();
    println!(
        "B12 scheduler fairness: 32 background launches -> {background_taken} admitted; 20 interactive launches -> {interactive_refused} refused; interactive start delay p99 {p99:?} (budget {START_DELAY_BUDGET:?})"
    );
    if interactive_refused > 0 {
        failures.push(format!(
            "{interactive_refused} interactive launches were refused"
        ));
    }
    if p99 > START_DELAY_BUDGET {
        failures.push(format!(
            "interactive start delay p99 {p99:?} is over the budget"
        ));
    }
}

/// B15: resident memory at 8, 16 and 32 concurrent runs that each stream 2,000 frames of 200 bytes, with the budget the
/// app gives the owner's runs and with one a quarter of the size.
async fn resident_memory(failures: &mut Vec<String>) {
    for (label, budget) in [
        ("64 MB budget", 64 * 1024 * 1024),
        ("8 MB budget", 8 * 1024 * 1024),
    ] {
        for count in [8_u128, 16, 32] {
            let capacity = Capacity {
                memory_bytes: budget,
                ..Capacity::flat(usize::MAX)
            };
            let hub = Hub::with_capacity(capacity, DecisionLog::new());
            let (runtime, config) = rig(Duration::from_millis(50), 2_000);
            let before = resident_kb();
            let mut watches = Vec::new();
            let mut refused = 0;
            for n in 0..count {
                match hub.launch(
                    Class::Interactive,
                    runtime.clone(),
                    run_id(10_000 + n),
                    opening(),
                    config.clone(),
                    |_| {},
                ) {
                    Ok(watch) => watches.push(watch),
                    Err(_) => refused += 1,
                }
                // Runs start streaming while later ones are still being launched, as real requests arrive.
                tokio::time::sleep(Duration::from_millis(2)).await;
            }
            let admitted = watches.len();
            for mut watch in watches {
                while watch.next().await.is_some() {}
            }
            let grown_kb = resident_kb().saturating_sub(before);
            let counted_kb = hub.load().memory_bytes / 1024;
            println!(
                "B15 resident memory, {label}: {count} concurrent -> {admitted} admitted, {refused} refused; resident +{grown_kb} KB, counted {counted_kb} KB"
            );
            // Frames are counted as they are kept; the process may hold a little more (allocator slack, the runs' tasks).
            let allowed_kb = budget / 1024 + 4 * 1024;
            if usize::try_from(grown_kb).is_ok_and(|grown| grown > allowed_kb) {
                failures.push(format!(
                    "{count} runs under the {label} grew resident memory by {grown_kb} KB"
                ));
            }
        }
    }
}

/// The heaviest thing the hub does: 32 runs streaming at once.
async fn heavy_load() {
    let hub = Hub::with_capacity(Capacity::flat(usize::MAX), DecisionLog::new());
    let (runtime, config) = rig(Duration::from_millis(20), 2_000);
    let watches: Vec<_> = (0..32)
        .map(|n| {
            hub.launch(
                Class::Interactive,
                runtime.clone(),
                run_id(50_000 + n),
                opening(),
                config.clone(),
                |_| {},
            )
            .expect("launches")
        })
        .collect();
    for mut watch in watches {
        while watch.next().await.is_some() {}
    }
}

/// B14. How late a sleeping task wakes under `heavy_load`. This box is shared, so one trial's worst case may be somebody
/// else's build; work of ours that stalls a worker would show in every trial, so the figure is the best of five.
async fn event_loop_stall(failures: &mut Vec<String>) {
    let mut best_loaded = Duration::MAX;
    let mut best_idle = Duration::MAX;
    for _ in 0..5 {
        let idle = StallMonitor::spawn();
        tokio::time::sleep(Duration::from_millis(600)).await;
        best_idle = best_idle.min(idle.worst_in_last_hour());
        let loaded = StallMonitor::spawn();
        heavy_load().await;
        best_loaded = best_loaded.min(loaded.worst_in_last_hour());
    }
    println!(
        "B14 event-loop stall: best of 5 trials, worst wake-up lateness {best_loaded:?} under 32 streaming runs, {best_idle:?} with nothing running (limit {STALL_BUDGET:?})"
    );
    if best_loaded > STALL_BUDGET {
        failures.push(format!(
            "an async worker stalled for {best_loaded:?} in every trial"
        ));
    }
}

#[tokio::main(flavor = "multi_thread", worker_threads = 2)]
async fn main() -> ExitCode {
    let mut failures = Vec::new();
    scheduler_fairness(&mut failures).await;
    resident_memory(&mut failures).await;
    event_loop_stall(&mut failures).await;
    if failures.is_empty() {
        return ExitCode::SUCCESS;
    }
    for failure in &failures {
        println!("FAILED: {failure}");
    }
    ExitCode::FAILURE
}
