//! Live runs: delivery by id, the stream's first and last frames, and cancelling when the watcher goes away.

use std::sync::Arc;
use std::time::Duration;

use agent_core::{
    CallId, Config, DetectorConfig, EffectClass, Frame, Limits, Message, Policy, Role, RoleId,
    RolePolicy, Run, RunId, RunState, Site, ToolCall, ToolName, Usage,
};
use agent_ports::{Inbound, ModelResponse, RunStore, Tool, ToolOutput};
use agent_testkit::{
    FakeClock, FnTool, InMemoryRunStore, ScriptedAdmission, ScriptedModel, descriptor,
};
use serde_json::json;
use uuid::Uuid;

use agent_core::fold;

use super::*;
use crate::Tools;

type TestRuntime = Runtime<ScriptedModel, Arc<InMemoryRunStore>, ScriptedAdmission, FakeClock>;

fn id(n: u128) -> RunId {
    RunId(Uuid::from_u128(n))
}

fn usage() -> Usage {
    Usage {
        input_tokens: 10,
        output_tokens: 5,
        cost_micros: 100,
    }
}

fn client_tool_call() -> ToolCall {
    ToolCall {
        id: CallId::new("c1").expect("id"),
        tool: ToolName::new("ui_open").expect("name"),
        args: json!({}),
    }
}

/// A run whose model calls one client tool, so it waits for the client until the test answers.
fn waiting_setup(store: Arc<InMemoryRunStore>) -> (Arc<TestRuntime>, Config) {
    let client: Arc<dyn Tool> = Arc::new(FnTool::new(
        descriptor("ui_open", EffectClass::Read, Site::Client),
        |_| Ok(ToolOutput::content(json!({}))),
    ));
    let tools = Tools::new(vec![client], &[]).expect("tools register");
    let role = RoleId::new("writer").expect("role");
    let config = Config {
        role: role.clone(),
        limits: Limits::default(),
        policy: Policy::new().with_role(
            role,
            RolePolicy {
                allowed_tools: tools.registry().iter().map(|t| t.name.clone()).collect(),
                allowed_effects: [EffectClass::Read].into(),
            },
        ),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };
    let model = ScriptedModel::new([
        Ok(ModelResponse {
            text: "opening".into(),
            calls: vec![client_tool_call()],
            usage: usage(),
        }),
        Ok(ModelResponse {
            text: "done".into(),
            calls: vec![],
            usage: usage(),
        }),
    ]);
    let runtime = Arc::new(Runtime {
        model,
        store,
        admission: ScriptedAdmission::default(),
        clock: FakeClock::new(0),
        tools,
    });
    (runtime, config)
}

fn opening() -> Vec<Message> {
    vec![Message::text(Role::User, "open the settings")]
}

async fn next_within(watch: &mut Watch) -> Option<Frame> {
    tokio::time::timeout(Duration::from_secs(5), watch.next())
        .await
        .expect("a frame arrives in time")
}

#[tokio::test]
async fn a_run_streams_started_then_its_effects_then_finished() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut watch = hub
        .launch(runtime, id(1), opening(), config, |_| {})
        .expect("launches");

    assert!(
        matches!(next_within(&mut watch).await, Some(Frame::Started { run, .. }) if run == id(1))
    );
    let mut saw_client_tool = false;
    while let Some(frame) = next_within(&mut watch).await {
        match frame {
            Frame::Effect { .. } => {
                saw_client_tool = true;
                hub.deliver(
                    id(1),
                    Inbound::ClientToolResult {
                        call: CallId::new("c1").expect("id"),
                        result: Ok(ToolOutput::content(json!({"ok": true}))),
                    },
                )
                .expect("the run is live");
            }
            Frame::Finished { run } => {
                assert_eq!(run.state, RunState::Done);
                assert!(saw_client_tool, "the client was asked to run its tool");
                return;
            }
            Frame::Failed { message } => panic!("unexpected failure: {message}"),
            _ => {}
        }
    }
    panic!("the stream ended without a Finished frame");
}

#[tokio::test]
async fn stop_from_another_request_cancels_the_run() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut watch = hub
        .launch(runtime, id(2), opening(), config, |_| {})
        .expect("launches");
    while let Some(frame) = next_within(&mut watch).await {
        if matches!(frame, Frame::Effect { .. }) {
            break;
        }
    }

    hub.deliver(id(2), Inbound::Cancel).expect("live");

    while let Some(frame) = next_within(&mut watch).await {
        if let Frame::Finished { run } = frame {
            assert_eq!(run.state, RunState::Cancelled);
            return;
        }
    }
    panic!("the stream ended without a Finished frame");
}

#[tokio::test]
async fn dropping_the_watcher_cancels_the_run_and_frees_its_id() {
    let hub = Hub::new();
    let store = Arc::new(InMemoryRunStore::new());
    let (runtime, config) = waiting_setup(store.clone());
    let replay_config = config.clone();
    let mut watch = hub
        .launch(runtime, id(3), opening(), config, |_| {})
        .expect("launches");
    while let Some(frame) = next_within(&mut watch).await {
        if matches!(frame, Frame::Effect { .. }) {
            break;
        }
    }
    assert_eq!(hub.live_runs(), 1);

    drop(watch);

    for _ in 0..200 {
        if hub.live_runs() == 0 {
            break;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    assert_eq!(hub.live_runs(), 0, "the run ended and left the hub");
    let events: Vec<_> = store
        .load(id(3))
        .await
        .expect("log loads")
        .iter()
        .map(|record| record.decode().expect("decodes").0)
        .collect();
    let (run, _) = fold(Run::new(id(3)), &events, &replay_config).expect("the log replays");
    assert_eq!(run.state, RunState::Cancelled);
}

#[tokio::test]
async fn a_run_id_cannot_be_live_twice_and_unknown_runs_are_refused() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let _watch = hub
        .launch(runtime.clone(), id(4), opening(), config.clone(), |_| {})
        .expect("launches");

    assert!(
        hub.launch(runtime, id(4), opening(), config, |_| {})
            .is_none()
    );
    assert_eq!(
        hub.deliver(id(99), Inbound::Cancel),
        Err(DeliverError::NotLive)
    );
}
