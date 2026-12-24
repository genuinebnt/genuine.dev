//! Live runs: delivery by id, the stream's first and last frames, runs that outlive their watcher, late watchers and the cap.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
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
use crate::capacity::{Capacity, Class, DecisionKind, DecisionLog, Refusal};

type TestRuntime = Runtime<ScriptedModel, Arc<InMemoryRunStore>, ScriptedAdmission, FakeClock>;

fn id(n: u128) -> RunId {
    RunId(Uuid::from_u128(n))
}

fn usage() -> Usage {
    Usage {
        input_tokens: 10,
        output_tokens: 5,
        cost_micros: 100,
        ..Usage::default()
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
    let script = [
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
    ];
    setup_with(store, script)
}

fn setup_with<const N: usize>(
    store: Arc<InMemoryRunStore>,
    script: [Result<ModelResponse, agent_ports::ModelError>; N],
) -> (Arc<TestRuntime>, Config) {
    let client: Arc<dyn Tool> = Arc::new(FnTool::new(
        descriptor("ui_open", EffectClass::Read, Site::Client),
        |_| Ok(ToolOutput::content(json!({}))),
    ));
    setup_of(client, store, script)
}

fn setup_of<const N: usize>(
    tool: Arc<dyn Tool>,
    store: Arc<InMemoryRunStore>,
    script: [Result<ModelResponse, agent_ports::ModelError>; N],
) -> (Arc<TestRuntime>, Config) {
    let tools = Tools::new(vec![tool], &[]).expect("tools register");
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
    let model = ScriptedModel::new(script);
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
        .launch(
            Class::Interactive,
            runtime,
            id(1),
            opening(),
            config,
            |_| {},
        )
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
        .launch(
            Class::Interactive,
            runtime,
            id(2),
            opening(),
            config,
            |_| {},
        )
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

async fn until_effect(watch: &mut Watch) {
    while let Some(frame) = next_within(watch).await {
        if matches!(frame, Frame::Effect { .. }) {
            return;
        }
    }
    panic!("the stream ended before the client was asked anything");
}

fn answer_client(hub: &Hub, run: RunId) {
    hub.deliver(
        run,
        Inbound::ClientToolResult {
            call: CallId::new("c1").expect("id"),
            result: Ok(ToolOutput::content(json!({"ok": true}))),
        },
    )
    .expect("the run is live");
}

#[tokio::test]
async fn a_run_keeps_going_when_its_watcher_goes_away_and_a_new_watcher_reads_it_all() {
    let hub = Hub::new();
    let store = Arc::new(InMemoryRunStore::new());
    let (runtime, config) = waiting_setup(store.clone());
    let replay_config = config.clone();
    let mut watch = hub
        .launch(
            Class::Interactive,
            runtime,
            id(3),
            opening(),
            config,
            |_| {},
        )
        .expect("launches");
    until_effect(&mut watch).await;
    let seen = watch.position();

    drop(watch);
    tokio::time::sleep(Duration::from_millis(20)).await;
    assert_eq!(
        hub.working_runs(),
        1,
        "the run did not stop with its watcher"
    );
    answer_client(&hub, id(3));

    let mut late = hub
        .watch(id(3), seen)
        .expect("the run can be watched again");
    let mut rest = Vec::new();
    while let Some(frame) = next_within(&mut late).await {
        rest.push(frame);
    }
    assert!(
        matches!(rest.last(), Some(Frame::Finished { run }) if run.state == RunState::Done),
        "the reconnected watcher saw the run finish"
    );
    assert!(
        !rest
            .iter()
            .any(|frame| matches!(frame, Frame::Started { .. })),
        "frames before `after` are not sent again"
    );
    let mut whole = hub.watch(id(3), 0).expect("an ended run stays readable");
    assert!(matches!(
        next_within(&mut whole).await,
        Some(Frame::Started { .. })
    ));
    assert_eq!(hub.working_runs(), 0);

    let events: Vec<_> = store
        .load(id(3))
        .await
        .expect("log loads")
        .iter()
        .map(|record| record.decode().expect("decodes").0)
        .collect();
    let (run, _) = fold(Run::new(id(3)), &events, &replay_config).expect("the log replays");
    assert_eq!(run.state, RunState::Done);
}

#[tokio::test]
async fn a_full_hub_refuses_a_launch_until_a_run_ends() {
    let hub = Hub::with_limit(1);
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut first = hub
        .launch(
            Class::Interactive,
            runtime.clone(),
            id(5),
            opening(),
            config.clone(),
            |_| {},
        )
        .expect("launches");
    until_effect(&mut first).await;

    assert_eq!(
        hub.launch(
            Class::Interactive,
            runtime.clone(),
            id(6),
            opening(),
            config.clone(),
            |_| {}
        )
        .err(),
        Some(LaunchError::Refused {
            class: Class::Interactive,
            reason: Refusal::Full
        })
    );

    hub.deliver(id(5), Inbound::Cancel).expect("live");
    while next_within(&mut first).await.is_some() {}
    for _ in 0..200 {
        if hub.working_runs() == 0 {
            break;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    assert!(
        hub.launch(
            Class::Interactive,
            runtime,
            id(6),
            opening(),
            config,
            |_| {}
        )
        .is_ok()
    );
}

#[tokio::test]
async fn what_is_said_after_a_tool_call_starts_a_new_paragraph() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut watch = hub
        .launch(
            Class::Interactive,
            runtime,
            id(12),
            opening(),
            config,
            |_| {},
        )
        .expect("launches");
    until_effect(&mut watch).await;
    answer_client(&hub, id(12));

    let mut said = String::new();
    let mut all = hub.watch(id(12), 0).expect("known");
    while let Some(frame) = next_within(&mut all).await {
        if let Frame::Text { text } = frame {
            said.push_str(&text);
        }
    }

    assert_eq!(said, "opening\n\ndone");
}

#[tokio::test]
async fn a_run_id_cannot_be_live_twice_and_unknown_runs_are_refused() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let _watch = hub
        .launch(
            Class::Interactive,
            runtime.clone(),
            id(4),
            opening(),
            config.clone(),
            |_| {},
        )
        .expect("launches");

    assert_eq!(
        hub.launch(
            Class::Interactive,
            runtime,
            id(4),
            opening(),
            config,
            |_| {}
        )
        .err(),
        Some(LaunchError::Duplicate)
    );
    assert_eq!(
        hub.deliver(id(99), Inbound::Cancel),
        Err(DeliverError::NotLive)
    );
}

#[tokio::test]
async fn the_owners_answer_sent_twice_is_one_answer_and_a_different_one_is_refused() {
    let hub = Hub::new();
    let ran = Arc::new(AtomicUsize::new(0));
    let counted = ran.clone();
    let mut asks = descriptor("ui_open", EffectClass::Read, Site::Server);
    asks.requires_owner = true;
    let tool = Arc::new(FnTool::new(asks, move |_| {
        counted.fetch_add(1, Ordering::SeqCst);
        Ok(ToolOutput::content(json!({})))
    }));
    let say = |text: &str, calls| {
        Ok(ModelResponse {
            text: text.into(),
            calls,
            usage: usage(),
        })
    };
    let script = [say("", vec![client_tool_call()]), say("done", vec![])];
    let (runtime, config) = setup_of(tool, Arc::new(InMemoryRunStore::new()), script);
    let mut watch = hub
        .launch(
            Class::Interactive,
            runtime,
            id(8),
            opening(),
            config,
            |_| {},
        )
        .expect("launches");
    until_effect(&mut watch).await;
    let answer = |approve| Inbound::OwnerDecision {
        call: CallId::new("c1").expect("id"),
        approve,
        edited: None,
    };

    hub.deliver(id(8), answer(true)).expect("the first answer");
    assert_eq!(hub.deliver(id(8), answer(true)), Ok(()));
    assert_eq!(
        hub.deliver(id(8), answer(false)),
        Err(DeliverError::NotWaiting)
    );
    while next_within(&mut watch).await.is_some() {}
    assert_eq!(
        hub.deliver(id(8), answer(true)),
        Ok(()),
        "the reply that was lost may be asked for after the run ended"
    );
    assert_eq!(ran.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn an_answer_is_taken_once_and_only_for_a_call_the_run_asked_about() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut watch = hub
        .launch(
            Class::Interactive,
            runtime,
            id(7),
            opening(),
            config,
            |_| {},
        )
        .expect("launches");
    until_effect(&mut watch).await;

    let stray = Inbound::OwnerDecision {
        call: CallId::new("c9").expect("id"),
        approve: true,
        edited: None,
    };
    assert_eq!(hub.deliver(id(7), stray), Err(DeliverError::NotWaiting));
    answer_client(&hub, id(7));
    let again = Inbound::ClientToolResult {
        call: CallId::new("c1").expect("id"),
        result: Ok(ToolOutput::content(json!({}))),
    };
    assert_eq!(hub.deliver(id(7), again), Err(DeliverError::NotWaiting));
}

#[tokio::test]
async fn a_draining_hub_takes_no_new_runs_and_waits_for_the_live_ones() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut first = hub
        .launch(
            Class::Interactive,
            runtime.clone(),
            id(8),
            opening(),
            config.clone(),
            |_| {},
        )
        .expect("launches");
    until_effect(&mut first).await;

    let draining = {
        let hub = hub.clone();
        tokio::spawn(async move { hub.drain(Duration::from_secs(5)).await })
    };
    for _ in 0..200 {
        if hub
            .launch(
                Class::Interactive,
                runtime.clone(),
                id(9),
                opening(),
                config.clone(),
                |_| {},
            )
            .err()
            == Some(LaunchError::Draining)
        {
            break;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    assert_eq!(
        hub.launch(
            Class::Interactive,
            runtime,
            id(9),
            opening(),
            config,
            |_| {}
        )
        .err(),
        Some(LaunchError::Draining)
    );

    answer_client(&hub, id(8));
    while next_within(&mut first).await.is_some() {}
    assert_eq!(draining.await.expect("drain ends"), 0);
}

#[tokio::test]
async fn a_drain_gives_up_on_a_run_that_does_not_end_and_reports_it() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut run = hub
        .launch(
            Class::Interactive,
            runtime,
            id(10),
            opening(),
            config,
            |_| {},
        )
        .expect("launches");
    until_effect(&mut run).await;
    assert_eq!(hub.drain(Duration::from_millis(150)).await, 1);
}

#[tokio::test]
async fn a_run_cut_off_while_waiting_for_the_client_carries_on_from_its_log() {
    let store = Arc::new(InMemoryRunStore::new());
    // The first process: the run asks the client for a tool and is then lost with its process.
    let first_hub = Hub::new();
    let (first_runtime, config) = waiting_setup(store.clone());
    let mut lost = first_hub
        .launch(
            Class::Interactive,
            first_runtime,
            id(11),
            opening(),
            config.clone(),
            |_| {},
        )
        .expect("launches");
    until_effect(&mut lost).await;

    // The next process reads the same log with a hub of its own and a model that only has the closing answer left.
    let second_hub = Hub::new();
    let (second_runtime, config) = setup_with(
        store,
        [Ok(ModelResponse {
            text: "done".into(),
            calls: vec![],
            usage: usage(),
        })],
    );
    let mut again = second_hub
        .resume(Class::Interactive, second_runtime, id(11), config, |_| {})
        .expect("resumes");
    until_effect(&mut again).await;
    answer_client(&second_hub, id(11));
    while let Some(frame) = next_within(&mut again).await {
        if let Frame::Finished { run } = frame {
            assert_eq!(run.state, RunState::Done);
            return;
        }
    }
    panic!("the resumed run never finished");
}

#[tokio::test]
async fn a_run_waiting_for_an_answer_is_listed_as_live_and_waiting_until_it_ends() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut watch = hub
        .launch(
            Class::Interactive,
            runtime,
            id(30),
            opening(),
            config,
            |_| {},
        )
        .expect("launches");
    until_effect(&mut watch).await;

    let live = hub.live();
    assert_eq!(live.len(), 1);
    assert_eq!(live[0].run, id(30));
    assert!(live[0].waiting, "the client tool is waiting for its result");
    assert_eq!(live[0].steps, 1);
    assert_eq!(
        live[0].latest_call.as_ref().map(|call| call.id.clone()),
        Some(CallId::new("c1").expect("id")),
        "the list says which call it started last"
    );

    answer_client(&hub, id(30));
    while let Some(frame) = next_within(&mut watch).await {
        if matches!(frame, Frame::Finished { .. }) {
            break;
        }
    }
    assert!(
        hub.live().is_empty(),
        "an ended run is no longer live, though its frames stay readable"
    );
}

#[tokio::test]
async fn a_paused_run_is_listed_as_paused_until_it_is_resumed_and_a_stop_still_ends_it() {
    let hub = Hub::new();
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut watch = hub
        .launch(
            Class::Interactive,
            runtime,
            id(31),
            opening(),
            config,
            |_| {},
        )
        .expect("launches");
    until_effect(&mut watch).await;
    assert!(!hub.live()[0].paused);

    hub.deliver(id(31), Inbound::Pause).expect("delivered");
    let mut said_hold = false;
    while let Some(frame) = next_within(&mut watch).await {
        if matches!(
            frame,
            Frame::Effect {
                effect: agent_core::Effect::Hold
            }
        ) {
            said_hold = true;
            break;
        }
    }
    assert!(said_hold, "the client is told the run holds still");
    assert!(hub.live()[0].paused);

    hub.deliver(id(31), Inbound::Resume).expect("delivered");
    while let Some(frame) = next_within(&mut watch).await {
        if matches!(
            frame,
            Frame::Effect {
                effect: agent_core::Effect::Release
            }
        ) {
            break;
        }
    }
    assert!(!hub.live()[0].paused);

    hub.deliver(id(31), Inbound::Cancel).expect("delivered");
    while let Some(frame) = next_within(&mut watch).await {
        if matches!(frame, Frame::Finished { .. }) {
            break;
        }
    }
    assert!(hub.live().is_empty());
}

mod child_runs {
    use super::*;
    use crate::child::{self, Lost};
    use agent_ports::CancellationToken;

    #[tokio::test]
    async fn a_child_hands_back_only_what_it_said_after_its_last_tool_call_and_what_it_used() {
        let hub = Hub::new();
        let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
        let watch = hub
            .launch(
                Class::Interactive,
                runtime,
                id(30),
                opening(),
                config,
                |_| {},
            )
            .expect("launches");
        // The browser's side of the child's one client tool, answered from a second watch.
        let mut answering = hub.watch(id(30), 0).expect("live");
        let answerer = hub.clone();
        tokio::spawn(async move {
            while let Some(frame) = answering.next().await {
                if matches!(frame, Frame::Effect { .. }) {
                    let _ = answerer.deliver(
                        id(30),
                        Inbound::ClientToolResult {
                            call: CallId::new("c1").expect("id"),
                            result: Ok(ToolOutput::content(json!({"ok": true}))),
                        },
                    );
                }
            }
        });

        let ended = child::follow(&hub, id(30), watch, &CancellationToken::new(), |_| {})
            .await
            .expect("the child ends");

        assert_eq!(
            ended.answer, "done",
            "\"opening\" was said before the tool call"
        );
        assert_eq!(ended.state, RunState::Done);
        assert_eq!(ended.usage.cost_micros, 200, "two model steps of 100");
    }

    #[tokio::test]
    async fn stopping_the_parent_stops_the_child_it_was_waiting_for() {
        let hub = Hub::new();
        let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
        let watch = hub
            .launch(
                Class::Interactive,
                runtime,
                id(31),
                opening(),
                config,
                |_| {},
            )
            .expect("launches");
        let mut observer = hub.watch(id(31), 0).expect("live");
        let parent = CancellationToken::new();
        let stopper = parent.clone();

        // The child waits for a client that never answers, so only the parent's stop can end this.
        let following = tokio::spawn({
            let hub = hub.clone();
            async move { child::follow(&hub, id(31), watch, &parent, |_| {}).await }
        });
        until_effect(&mut observer).await;
        stopper.cancel();

        assert_eq!(
            following.await.expect("joins").expect_err("no answer"),
            Lost::ParentEnded
        );
        while let Some(frame) = next_within(&mut observer).await {
            if let Frame::Finished { run } = frame {
                assert_eq!(run.state, RunState::Cancelled);
                return;
            }
        }
        panic!("the child kept running after its parent was stopped");
    }
}

/// A hub with room for four runs, where one slot is kept for the owner's own questions.
fn four_slots_one_reserved() -> (Hub, DecisionLog) {
    let decisions = DecisionLog::new();
    let capacity = Capacity {
        total: 4,
        per_class: [4, 3, 2, 2],
        reserved_for_interactive: 1,
        memory_bytes: usize::MAX,
    };
    (Hub::with_capacity(capacity, decisions.clone()), decisions)
}

async fn launch_waiting(hub: &Hub, class: Class, n: u128) -> Result<Watch, LaunchError> {
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut watch = hub.launch(class, runtime, id(n), opening(), config, |_| {})?;
    until_effect(&mut watch).await;
    Ok(watch)
}

#[tokio::test]
async fn background_work_cannot_take_the_slot_kept_for_the_owner() {
    let (hub, decisions) = four_slots_one_reserved();
    let _first = launch_waiting(&hub, Class::Background, 1)
        .await
        .expect("one background run");
    let _second = launch_waiting(&hub, Class::Background, 2)
        .await
        .expect("a second");
    let _check = launch_waiting(&hub, Class::Check, 3)
        .await
        .expect("a check");

    let refused = launch_waiting(&hub, Class::Background, 4).await.err();
    assert_eq!(
        refused,
        Some(LaunchError::Refused {
            class: Class::Background,
            reason: Refusal::Full
        })
    );
    launch_waiting(&hub, Class::Interactive, 5)
        .await
        .expect("the owner's question takes the reserved slot");
    assert!(matches!(
        decisions.recent(1)[0].kind,
        DecisionKind::Refused {
            class: Class::Background,
            reason: Refusal::Full
        }
    ));
}

/// A background run whose place four questions of the owner's have taken, with its answer from the client just in, so its
/// next model call is what it holds at.
async fn set_aside(hub: &Hub) -> (Arc<TestRuntime>, Watch) {
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let mut background = hub
        .launch(
            Class::Background,
            runtime.clone(),
            id(1),
            opening(),
            config,
            |_| {},
        )
        .expect("room");
    until_effect(&mut background).await;
    for n in 2..=5 {
        launch_waiting(hub, Class::Interactive, n)
            .await
            .expect("the fourth question takes the background run's place");
    }
    hub.deliver(
        id(1),
        Inbound::ClientToolResult {
            call: CallId::new("c1").expect("id"),
            result: Ok(ToolOutput::content(json!({}))),
        },
    )
    .expect("live");
    tokio::time::sleep(Duration::from_secs(10)).await;
    (runtime, background)
}

#[tokio::test(start_paused = true)]
async fn a_background_run_gives_its_place_to_the_owners_question_and_goes_on_when_there_is_room() {
    let (hub, decisions) = four_slots_one_reserved();
    let (runtime, mut background) = set_aside(&hub).await;
    assert_eq!(hub.load().live, [4, 0, 0, 0]);
    assert_eq!(runtime.model.requests().len(), 1, "it holds");
    assert_eq!(
        hub.no_room(Class::Interactive),
        Some(Refusal::Full),
        "there is nobody left to step aside"
    );

    for n in [2, 3] {
        hub.deliver(id(n), Inbound::Cancel).expect("live");
    }
    while background.next().await.is_some() {}
    assert_eq!(runtime.model.requests().len(), 2, "it went on");
    let kinds: Vec<_> = decisions.recent(8).into_iter().map(|d| d.kind).collect();
    assert!(
        matches!(
            kinds[..],
            [
                DecisionKind::BackgroundSteppedBack { aged: false, .. },
                DecisionKind::BackgroundSteppedAside
            ]
        ),
        "{kinds:?}"
    );
}

#[tokio::test(start_paused = true)]
async fn a_background_run_that_stepped_aside_goes_on_after_two_minutes_even_without_room() {
    let (hub, _) = four_slots_one_reserved();
    let (runtime, mut background) = set_aside(&hub).await;
    let began = tokio::time::Instant::now();
    while background.next().await.is_some() {}
    assert_eq!(runtime.model.requests().len(), 2);
    assert!(began.elapsed() > Duration::from_secs(100));
}

#[tokio::test(start_paused = true)]
async fn stop_reaches_a_run_that_stepped_aside() {
    let (hub, _) = four_slots_one_reserved();
    let (runtime, mut background) = set_aside(&hub).await;
    let asked = tokio::time::Instant::now();
    hub.deliver(id(1), Inbound::Cancel).expect("live");
    while background.next().await.is_some() {}
    assert!(asked.elapsed() < Duration::from_secs(1));
    assert_eq!(runtime.model.requests().len(), 1);
}

#[tokio::test]
async fn a_class_stops_at_its_own_limit_while_others_still_start() {
    let (hub, _) = four_slots_one_reserved();
    for n in 1..=2 {
        launch_waiting(&hub, Class::Check, n)
            .await
            .expect("within the check limit");
    }
    assert!(launch_waiting(&hub, Class::Check, 3).await.is_err());
    launch_waiting(&hub, Class::Edit, 4)
        .await
        .expect("an edit still starts");
    assert_eq!(hub.load().live, [0, 1, 2, 0]);
}

#[tokio::test]
async fn a_run_that_stands_still_takes_no_slot_until_it_goes_on() {
    let hub = Hub::with_limit(1);
    let mut first = launch_waiting(&hub, Class::Interactive, 1)
        .await
        .expect("room for one");
    assert!(launch_waiting(&hub, Class::Interactive, 2).await.is_err());

    hub.deliver(id(1), Inbound::Pause).expect("live");
    until_effect(&mut first).await;
    assert_eq!(hub.working_runs(), 0);
    let mut second = launch_waiting(&hub, Class::Interactive, 3)
        .await
        .expect("the paused run gave its slot up");
    hub.deliver(id(3), Inbound::Cancel).expect("live");
    while next_within(&mut second).await.is_some() {}

    hub.deliver(id(1), Inbound::Resume).expect("live");
    until_effect(&mut first).await;
    assert_eq!(hub.working_runs(), 1);
}

#[tokio::test]
async fn a_hub_whose_runs_hold_all_the_memory_it_may_refuses_a_new_run() {
    let (runtime, config) = waiting_setup(Arc::new(InMemoryRunStore::new()));
    let hub = Hub::with_capacity(Capacity::flat(8), DecisionLog::new());
    let mut ended = hub
        .launch(
            Class::Interactive,
            runtime.clone(),
            id(1),
            opening(),
            config.clone(),
            |_| {},
        )
        .expect("launches");
    until_effect(&mut ended).await;
    hub.deliver(id(1), Inbound::Cancel).expect("live");
    while next_within(&mut ended).await.is_some() {}
    assert!(
        hub.load().memory_bytes > 0,
        "an ended run keeps its frames for a while, and they count"
    );
    let load = hub.load();
    assert_eq!(
        load.holdings,
        [Holding {
            run: id(1),
            class: Class::Interactive,
            bytes: load.memory_bytes,
            live: false,
        }]
    );

    let no_room = Capacity {
        memory_bytes: 1,
        ..Capacity::flat(8)
    };
    let full = Hub::with_capacity(no_room, DecisionLog::new());
    assert_eq!(
        full.launch(
            Class::Interactive,
            runtime,
            id(2),
            opening(),
            config,
            |_| {}
        )
        .err(),
        Some(LaunchError::Refused {
            class: Class::Interactive,
            reason: Refusal::Memory
        })
    );
}

#[tokio::test]
async fn a_runs_start_delay_is_measured_from_launch_to_its_first_model_request() {
    let hub = Hub::new();
    let mut watch = launch_waiting(&hub, Class::Interactive, 1)
        .await
        .expect("launches");
    let delay = hub.load().start_delay_p99[Class::Interactive.index()];
    assert!(delay.is_some_and(|delay| delay < Duration::from_secs(1)));
    assert_eq!(hub.load().start_delay_p99[Class::Background.index()], None);
    hub.deliver(id(1), Inbound::Cancel).expect("live");
    while next_within(&mut watch).await.is_some() {}
}

fn refused() -> LaunchError {
    LaunchError::Refused {
        class: Class::Interactive,
        reason: Refusal::Full,
    }
}

const PATIENCE: Duration = Duration::from_secs(10);
const POLL: Duration = Duration::from_millis(250);

#[tokio::test(start_paused = true)]
async fn a_refused_launch_waits_for_room_and_goes_in_when_a_slot_frees() {
    let hub = Hub::with_limit(1).with_waiting_room(2, PATIENCE, POLL);
    let attempts = std::sync::atomic::AtomicUsize::new(0);

    let admitted = hub
        .when_room(|| {
            if attempts.fetch_add(1, Ordering::SeqCst) < 3 {
                Err(refused())
            } else {
                Ok("in")
            }
        })
        .await;

    assert_eq!(admitted, Ok("in"));
    assert_eq!(attempts.load(Ordering::SeqCst), 4);
}

#[tokio::test(start_paused = true)]
async fn a_launch_that_waits_out_its_patience_is_refused_after_all() {
    let hub = Hub::with_limit(1).with_waiting_room(2, PATIENCE, POLL);
    let started = tokio::time::Instant::now();

    let result: Result<(), LaunchError> = hub.when_room(|| Err(refused())).await;

    assert_eq!(result, Err(refused()));
    assert!(started.elapsed() >= PATIENCE && started.elapsed() < PATIENCE + POLL);
}

#[tokio::test(start_paused = true)]
async fn a_full_line_refuses_the_next_launch_without_waiting() {
    let hub = Hub::with_limit(1).with_waiting_room(1, PATIENCE, POLL);
    let waiting = {
        let hub = hub.clone();
        tokio::spawn(async move { hub.when_room(|| Err::<(), _>(refused())).await })
    };
    tokio::time::sleep(POLL).await;
    let started = tokio::time::Instant::now();

    let result: Result<(), LaunchError> = hub.when_room(|| Err(refused())).await;

    assert_eq!(result, Err(refused()));
    assert!(started.elapsed() < POLL, "it was turned away, not queued");
    assert_eq!(waiting.await.expect("joined"), Err(refused()));
}

#[tokio::test(start_paused = true)]
async fn launches_are_admitted_in_the_order_they_arrived() {
    let hub = Hub::with_limit(1).with_waiting_room(4, PATIENCE, POLL);
    let room = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let order = Arc::new(Mutex::new(Vec::new()));
    let mut waiters = Vec::new();
    for turn in 0..3_u32 {
        let (hub, room, order) = (hub.clone(), room.clone(), order.clone());
        waiters.push(tokio::spawn(async move {
            let result = hub
                .when_room(|| {
                    // One slot frees up per admission, so each waiter that is let in takes it for itself.
                    if room.swap(false, Ordering::SeqCst) {
                        Ok(turn)
                    } else {
                        Err(refused())
                    }
                })
                .await;
            if let Ok(turn) = result {
                order
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner())
                    .push(turn);
            }
        }));
        tokio::time::sleep(Duration::from_millis(10)).await;
    }

    for _ in 0..3 {
        room.store(true, Ordering::SeqCst);
        tokio::time::sleep(POLL * 2).await;
    }
    for waiter in waiters {
        waiter.await.expect("joined");
    }

    assert_eq!(
        *order
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()),
        [0, 1, 2]
    );
}

#[tokio::test]
async fn without_a_waiting_room_a_refused_launch_is_refused_at_once() {
    let hub = Hub::with_limit(1);

    let result: Result<(), LaunchError> = hub.when_room(|| Err(refused())).await;

    assert_eq!(result, Err(refused()));
}

/// Notes what it is given, in order.
#[derive(Default)]
struct Recording(std::sync::Mutex<Vec<Frame>>);

impl FrameLog for Recording {
    fn record(&self, _run: RunId, frame: &Frame) {
        self.0.lock().expect("lock").push(frame.clone());
    }
}

fn sink_logging_to(log: Arc<Recording>) -> FrameSink {
    FrameSink {
        shared: Arc::new(Shared::new(Arc::default())),
        launched: None,
        start_delays: Arc::new(std::array::from_fn(|_| crate::capacity::Recent::new())),
        class: Class::Interactive,
        log: Some((log, id(1))),
        last_said: HashMap::new(),
        mid_line: false,
        new_step: false,
    }
}

#[test]
fn a_heartbeat_is_kept_only_when_it_says_something_new() {
    let log = Arc::new(Recording::default());
    let mut sink = sink_logging_to(log.clone());
    let call = CallId::new("c1").expect("id");

    sink.progress(&call, "reading posts", Some(1), Some(4));
    sink.heartbeat(&call, Some("reading posts"), Some(1), Some(4));
    sink.heartbeat(&call, Some("reading posts"), Some(1), Some(4));
    sink.progress(&call, "reading posts", Some(2), Some(4));
    sink.heartbeat(&call, Some("reading posts"), Some(2), Some(4));
    sink.heartbeat(&call, Some("reading posts"), Some(3), Some(4));

    let kept: Vec<&str> = log
        .0
        .lock()
        .expect("lock")
        .iter()
        .map(|frame| match frame {
            Frame::Progress { .. } => "progress",
            Frame::Heartbeat { .. } => "heartbeat",
            _ => "other",
        })
        .collect();
    assert_eq!(kept, ["progress", "progress", "heartbeat"]);
}

#[test]
fn a_partial_result_is_kept_and_the_stream_still_gets_every_heartbeat() {
    let log = Arc::new(Recording::default());
    let mut sink = sink_logging_to(log.clone());
    let call = CallId::new("c1").expect("id");

    sink.partial(&call, &json!({ "found": 2 }));
    sink.heartbeat(&call, None, None, None);
    sink.heartbeat(&call, None, None, None);

    assert_eq!(
        log.0.lock().expect("lock").len(),
        2,
        "the partial and the first heartbeat; the repeat is not kept"
    );
    let live = sink.shared.feed().frames.len();
    assert_eq!(live, 3, "the live stream is not thinned");
}
