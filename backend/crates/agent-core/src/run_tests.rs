//! State-machine tests: legal and illegal transitions, resume, cancel at every state, stop rules,
//! replay, and a property test that no event order can break the run's invariants.

use proptest::prelude::*;
use serde_json::json;
use uuid::Uuid;

use crate::event::*;
use crate::ids::*;
use crate::policy::{DenyReason, Policy, RolePolicy};
use crate::run::*;
use crate::stagnation::{DetectorConfig, Pattern};
use crate::stop::{Limits, StopReason, Usage};
use crate::tool::testing::descriptor;
use crate::tool::{EffectClass, Registry, Site};

fn tool(name: &str) -> ToolName {
    ToolName::new(name).expect("valid tool name")
}

fn call(id: &str, name: &str, args: serde_json::Value) -> ToolCall {
    ToolCall {
        id: CallId::new(id).expect("valid call id"),
        tool: tool(name),
        args,
    }
}

fn config_with(limits: Limits) -> Config {
    let mut ask = descriptor("ask_me", EffectClass::Propose, Site::Client);
    ask.requires_owner = true;
    let mut settle = descriptor("settle", EffectClass::Propose, Site::Client);
    settle.owner_when_tainted = true;
    let registry = Registry::build(
        [
            descriptor("get_draft", EffectClass::Read, Site::Client),
            descriptor("read_post", EffectClass::Read, Site::Server),
            descriptor("propose_edit", EffectClass::Propose, Site::Client),
            ask,
            settle,
            descriptor("forbidden", EffectClass::Read, Site::Server),
        ],
        &["publish", "delete", "send", "deploy"],
    )
    .expect("registry builds");
    let role = RoleId::new("writer").expect("valid role");
    let policy = Policy::new().with_role(
        role.clone(),
        RolePolicy {
            allowed_tools: ["get_draft", "read_post", "propose_edit", "ask_me", "settle"]
                .iter()
                .map(|n| tool(n))
                .collect(),
            allowed_effects: [EffectClass::Read, EffectClass::Propose].into(),
        },
    );
    Config {
        role,
        limits,
        policy,
        registry,
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    }
}

fn config() -> Config {
    config_with(Limits::default())
}

fn run() -> Run {
    Run::new(RunId(Uuid::nil()))
}

fn ok(result_hash: u64) -> ToolOutcome {
    ToolOutcome::Ok {
        result_hash,
        new_artifact: false,
        proposal_range: None,
        outside_text: false,
        spent: Default::default(),
    }
}

fn ok_with_outside_text(result_hash: u64) -> ToolOutcome {
    ToolOutcome::Ok {
        result_hash,
        new_artifact: false,
        proposal_range: None,
        outside_text: true,
        spent: Default::default(),
    }
}

fn model(calls: Vec<ToolCall>) -> Event {
    Event::ModelFinished {
        now_ms: 10,
        usage: Usage {
            input_tokens: 100,
            output_tokens: 20,
            cost_micros: 1_000,
            ..Usage::default()
        },
        calls,
        attempts: 0,
        unmade_change: false,
    }
}

fn result(id: &str, outcome: ToolOutcome) -> Event {
    Event::ToolResult {
        now_ms: 20,
        call: CallId::new(id).expect("valid call id"),
        outcome,
    }
}

fn apply(run: Run, event: Event, cfg: &Config) -> Step {
    step(run, event, cfg).expect("event is legal")
}

fn started(cfg: &Config) -> Run {
    apply(
        run(),
        Event::Start {
            now_ms: 0,
            outside_text: false,
        },
        cfg,
    )
    .run
}

#[test]
fn start_asks_the_model_for_step_one() {
    let stepped = apply(
        run(),
        Event::Start {
            now_ms: 5,
            outside_text: false,
        },
        &config(),
    );
    assert_eq!(stepped.run.state, RunState::Running);
    assert_eq!(
        stepped.effects,
        vec![Effect::CallModel {
            step: 1,
            nudge: None
        }]
    );
}

#[test]
fn a_final_answer_finishes_the_run() {
    let cfg = config();
    let stepped = apply(started(&cfg), model(vec![]), &cfg);
    assert_eq!(stepped.run.state, RunState::Done);
    assert_eq!(stepped.effects, vec![Effect::Finish]);
    assert_eq!(stepped.run.steps, 1);
}

#[test]
fn a_server_tool_runs_then_the_model_is_called_again() {
    let cfg = config();
    let c = call("c1", "read_post", json!({"slug": "a"}));
    let stepped = apply(started(&cfg), model(vec![c.clone()]), &cfg);
    assert_eq!(stepped.run.state, RunState::Running);
    assert_eq!(
        stepped.effects,
        vec![Effect::RunTool {
            call: c,
            site: Site::Server
        }]
    );
    let after = apply(stepped.run, result("c1", ok(1)), &cfg);
    assert_eq!(
        after.effects,
        vec![Effect::CallModel {
            step: 2,
            nudge: None
        }]
    );
}

#[test]
fn an_editor_tool_puts_the_run_in_awaiting_client_tool() {
    let cfg = config();
    let stepped = apply(
        started(&cfg),
        model(vec![call("c1", "get_draft", json!({}))]),
        &cfg,
    );
    assert_eq!(stepped.run.state, RunState::AwaitingClientTool);
}

#[test]
fn parallel_calls_must_all_finish_before_the_next_model_call() {
    let cfg = config();
    let calls = vec![
        call("a", "read_post", json!({"slug": "a"})),
        call("b", "read_post", json!({"slug": "b"})),
    ];
    let stepped = apply(started(&cfg), model(calls), &cfg);
    let first = apply(stepped.run, result("b", ok(1)), &cfg);
    assert!(first.effects.is_empty());
    assert_eq!(first.run.state, RunState::Running);
    let second = apply(first.run, result("a", ok(2)), &cfg);
    assert_eq!(
        second.effects,
        vec![Effect::CallModel {
            step: 2,
            nudge: None
        }]
    );
}

#[test]
fn a_tool_that_needs_the_owner_waits_for_a_yes() {
    let cfg = config();
    let c = call("c1", "ask_me", json!({}));
    let stepped = apply(started(&cfg), model(vec![c.clone()]), &cfg);
    assert_eq!(stepped.run.state, RunState::AwaitingOwner);
    assert_eq!(
        stepped.effects,
        vec![Effect::RequestOwner { call: c.clone() }]
    );
    let approved = apply(
        stepped.run,
        Event::OwnerDecision {
            now_ms: 30,
            call: c.id.clone(),
            approve: true,
            edited: None,
        },
        &cfg,
    );
    assert_eq!(
        approved.effects,
        vec![Effect::RunTool {
            call: c,
            site: Site::Client
        }]
    );
    assert_eq!(approved.run.state, RunState::AwaitingClientTool);
}

#[test]
fn a_tool_that_asks_only_when_tainted_runs_freely_until_outside_text_has_been_read() {
    let cfg = config();
    let clean = apply(
        started(&cfg),
        model(vec![call("c1", "settle", json!({}))]),
        &cfg,
    );
    assert_eq!(
        clean.run.state,
        RunState::AwaitingClientTool,
        "no card while the run is clean"
    );

    let read = apply(
        started(&cfg),
        model(vec![call("r1", "get_draft", json!({}))]),
        &cfg,
    );
    let after_read = apply(read.run, result("r1", ok_with_outside_text(7)), &cfg);
    assert!(after_read.run.outside_text);
    let tainted = apply(
        after_read.run,
        model(vec![call("c2", "settle", json!({}))]),
        &cfg,
    );
    assert_eq!(
        tainted.run.state,
        RunState::AwaitingOwner,
        "the owner is asked once outside text is in"
    );
}

#[test]
fn an_owner_refusal_is_reported_to_the_model_and_the_run_continues() {
    let cfg = config();
    let c = call("c1", "ask_me", json!({}));
    let waiting = apply(started(&cfg), model(vec![c.clone()]), &cfg).run;
    let refused = apply(
        waiting,
        Event::OwnerDecision {
            now_ms: 30,
            call: c.id.clone(),
            approve: false,
            edited: None,
        },
        &cfg,
    );
    assert_eq!(
        refused.effects,
        vec![
            Effect::ReportDenied {
                call: c,
                reason: DenyReason::OwnerDenied
            },
            Effect::CallModel {
                step: 2,
                nudge: None
            }
        ]
    );
}

#[test]
fn an_unregistered_tool_is_denied_as_data_and_the_run_continues() {
    let cfg = config();
    let c = call("c1", "publish_post", json!({}));
    let stepped = apply(started(&cfg), model(vec![c.clone()]), &cfg);
    assert_eq!(
        stepped.effects,
        vec![
            Effect::ReportDenied {
                call: c,
                reason: DenyReason::UnknownTool
            },
            Effect::CallModel {
                step: 2,
                nudge: None
            }
        ]
    );
}

#[test]
fn a_registered_tool_outside_the_role_allow_list_is_denied() {
    let cfg = config();
    let c = call("c1", "forbidden", json!({}));
    let stepped = apply(started(&cfg), model(vec![c.clone()]), &cfg);
    assert_eq!(
        stepped.effects[0],
        Effect::ReportDenied {
            call: c,
            reason: DenyReason::NotAllowedForRole
        }
    );
}

#[test]
fn the_calls_of_the_step_that_reaches_a_limit_run_before_the_run_stops() {
    let cfg = config_with(Limits {
        max_steps: 2,
        ..Limits::default()
    });
    let first = model(vec![call("c1", "read_post", json!({"slug": "a"}))]);
    let current = apply(started(&cfg), first, &cfg).run;
    let current = apply(current, result("c1", ok(1)), &cfg).run;

    let last = call("c2", "read_post", json!({"slug": "b"}));
    let stepped = apply(current, model(vec![last.clone()]), &cfg);
    assert_eq!(
        stepped.effects,
        vec![Effect::RunTool {
            call: last,
            site: Site::Server
        }]
    );

    let stopped = apply(stepped.run, result("c2", ok(2)), &cfg);
    assert_eq!(
        stopped.effects,
        vec![Effect::Stop {
            reason: StopReason::MaxSteps
        }]
    );
    assert_eq!(
        stopped.run.state,
        RunState::Failed(Failure::Stopped {
            reason: StopReason::MaxSteps
        })
    );
}

#[test]
fn a_long_draft_read_again_at_each_step_is_not_a_stuck_run() {
    let cfg = config();
    let c = call("c1", "read_post", json!({"slug": "a"}));
    let reading = Event::ModelFinished {
        usage: Usage {
            input_tokens: cfg.detectors.no_progress_tokens * 2,
            output_tokens: 30,
            ..Usage::default()
        },
        calls: vec![c],
        attempts: 1,
        now_ms: 0,
        unmade_change: false,
    };

    let stepped = apply(started(&cfg), reading, &cfg);

    assert_eq!(stepped.run.nudge, None);
}

#[test]
fn the_cost_limit_stops_the_run_and_cannot_be_overshot_by_a_long_run() {
    let cfg = config_with(Limits {
        max_cost_micros: 2_500,
        max_steps: 100,
        ..Limits::default()
    });
    let mut current = started(&cfg);
    let mut stopped_at = None;
    for index in 0..10 {
        let id = format!("c{index}");
        let stepped = apply(
            current,
            model(vec![call(&id, "read_post", json!({"n": index}))]),
            &cfg,
        );
        let after = apply(stepped.run, result(&id, ok(index as u64 + 1)), &cfg);
        if let Some(Effect::Stop { reason }) = after.effects.first() {
            assert_eq!(*reason, StopReason::Cost);
            stopped_at = Some(index);
            break;
        }
        current = after.run;
    }
    assert_eq!(
        stopped_at,
        Some(2),
        "1 000 µ$ per step, so the third step reaches 2 500"
    );
}

#[test]
fn what_a_tool_spent_counts_against_the_run_and_can_end_it_before_the_next_model_step() {
    let cfg = config_with(Limits {
        max_cost_micros: 5_000,
        ..Limits::default()
    });
    let c = call("c1", "read_post", json!({"slug": "a"}));
    let stepped = apply(started(&cfg), model(vec![c]), &cfg);
    let delegated = ToolOutcome::Ok {
        result_hash: 1,
        new_artifact: false,
        proposal_range: None,
        outside_text: false,
        spent: Usage {
            input_tokens: 500,
            output_tokens: 100,
            cost_micros: 4_500,
            ..Usage::default()
        },
    };

    let after = apply(stepped.run, result("c1", delegated), &cfg);

    assert_eq!(
        after.run.usage.cost_micros, 5_500,
        "1 000 for the step and 4 500 spent by the tool"
    );
    assert_eq!(
        after.effects.first(),
        Some(&Effect::Stop {
            reason: StopReason::Cost
        })
    );
}

#[test]
fn a_tool_that_spent_nothing_leaves_the_budget_as_the_model_steps_made_it() {
    let cfg = config();
    let c = call("c1", "read_post", json!({"slug": "a"}));
    let stepped = apply(started(&cfg), model(vec![c]), &cfg);

    let after = apply(stepped.run, result("c1", ok(1)), &cfg);

    assert_eq!(after.run.usage.cost_micros, 1_000);
}

#[test]
fn the_wall_clock_limit_fires_on_a_tick() {
    let cfg = config_with(Limits {
        max_wall_ms: 1_000,
        ..Limits::default()
    });
    let waiting = apply(
        started(&cfg),
        model(vec![call("c1", "get_draft", json!({}))]),
        &cfg,
    )
    .run;
    let early = apply(waiting.clone(), Event::Tick { now_ms: 500 }, &cfg);
    assert!(early.effects.is_empty());
    let late = apply(waiting, Event::Tick { now_ms: 1_000 }, &cfg);
    assert_eq!(
        late.effects,
        vec![Effect::Stop {
            reason: StopReason::WallTime
        }]
    );
}

#[test]
fn three_failing_tool_calls_in_a_row_stop_the_run() {
    let cfg = config();
    let mut current = started(&cfg);
    let mut last = None;
    for index in 0..3 {
        let id = format!("c{index}");
        let stepped = apply(
            current,
            model(vec![call(&id, "read_post", json!({"n": index}))]),
            &cfg,
        );
        let failed = apply(
            stepped.run,
            result(
                &id,
                ToolOutcome::Err {
                    class: ToolErrorClass::Failed,
                    failure: 0,
                },
            ),
            &cfg,
        );
        last = Some(failed.effects.clone());
        current = failed.run;
    }
    assert_eq!(
        last,
        Some(vec![Effect::Stop {
            reason: StopReason::ConsecutiveToolErrors
        }])
    );
}

#[test]
fn a_success_resets_the_consecutive_error_count() {
    let cfg = config();
    let mut current = started(&cfg);
    let outcomes = [
        ToolOutcome::Err {
            class: ToolErrorClass::Failed,
            failure: 0,
        },
        ToolOutcome::Err {
            class: ToolErrorClass::Failed,
            failure: 0,
        },
        ok(9),
        ToolOutcome::Err {
            class: ToolErrorClass::Failed,
            failure: 0,
        },
        ToolOutcome::Err {
            class: ToolErrorClass::Failed,
            failure: 0,
        },
    ];
    for (index, outcome) in outcomes.into_iter().enumerate() {
        let id = format!("c{index}");
        let stepped = apply(
            current,
            model(vec![call(&id, "read_post", json!({"n": index}))]),
            &cfg,
        );
        let after = apply(stepped.run, result(&id, outcome), &cfg);
        assert!(
            !after.run.state.is_terminal(),
            "stopped too early at {index}"
        );
        current = after.run;
    }
}

#[test]
fn an_answer_that_claims_a_change_nobody_made_is_sent_back_once_and_then_stands() {
    let claim = || {
        let mut event = model(vec![]);
        if let Event::ModelFinished { unmade_change, .. } = &mut event {
            *unmade_change = true;
        }
        event
    };
    let cfg = config();
    let sent_back = apply(started(&cfg), claim(), &cfg);
    assert!(matches!(
        sent_back.effects[..],
        [Effect::CallModel {
            nudge: Some(Nudge {
                pattern: Pattern::UnmadeChange
            }),
            ..
        }]
    ));
    assert_eq!(
        apply(sent_back.run, claim(), &cfg).run.state,
        RunState::Done
    );

    let mut spent = config();
    spent.limits.max_steps = 1;
    let last_step = apply(started(&spent), claim(), &spent);
    assert_eq!(
        last_step.run.state,
        RunState::Done,
        "no step is left to ask"
    );
}

#[test]
fn the_first_loop_sends_one_nudge_and_the_second_stops_the_run() {
    let cfg = config();
    let mut current = started(&cfg);
    let mut nudge_seen = false;
    let mut stopped = None;
    for index in 0..8 {
        let id = format!("c{index}");
        let stepped = apply(
            current,
            model(vec![call(&id, "read_post", json!({"slug": "same"}))]),
            &cfg,
        );
        if let Some(Effect::Stop { reason }) = stepped.effects.first() {
            stopped = Some(reason.clone());
            break;
        }
        let after = apply(stepped.run, result(&id, ok(7)), &cfg);
        if let Some(Effect::CallModel { nudge: Some(_), .. }) = after.effects.first() {
            nudge_seen = true;
        }
        current = after.run;
    }
    assert!(nudge_seen, "the model should be nudged first");
    assert!(
        matches!(stopped, Some(StopReason::Stagnation { .. })),
        "then the run stops: {stopped:?}"
    );
}

#[test]
fn a_denied_admission_suspends_and_raising_the_cap_resumes_the_same_step() {
    let cfg = config();
    let denied = apply(started(&cfg), Event::AdmitDenied { now_ms: 5 }, &cfg);
    assert_eq!(denied.run.state, RunState::BudgetStopped);
    assert_eq!(denied.effects, vec![Effect::Suspend]);
    let resumed = apply(denied.run, Event::BudgetRaised { now_ms: 900 }, &cfg);
    assert_eq!(resumed.run.state, RunState::Running);
    assert_eq!(
        resumed.effects,
        vec![
            Effect::Release,
            Effect::CallModel {
                step: 1,
                nudge: None
            }
        ]
    );
    assert_eq!(
        resumed.run.elapsed(900),
        5,
        "the wait for budget is not the run's time"
    );
}

#[test]
fn a_run_held_by_the_budget_is_not_ended_by_the_wall_clock() {
    let cfg = config();
    let held = apply(started(&cfg), Event::AdmitDenied { now_ms: 10 }, &cfg);
    let week = 7 * 24 * 3_600_000;

    let ticked = apply(held.run, Event::Tick { now_ms: week }, &cfg);

    assert_eq!(ticked.run.state, RunState::BudgetStopped);
}

#[test]
fn a_model_failure_ends_the_run_with_its_class() {
    let cfg = config();
    let stepped = apply(
        started(&cfg),
        Event::ModelFailed {
            now_ms: 5,
            class: ErrorClass::Auth,
            attempts: 0,
        },
        &cfg,
    );
    assert_eq!(
        stepped.run.state,
        RunState::Failed(Failure::Model {
            class: ErrorClass::Auth
        })
    );
    assert_eq!(
        stepped.effects,
        vec![Effect::Fail {
            class: ErrorClass::Auth
        }]
    );
}

fn run_in_every_state(cfg: &Config) -> Vec<(&'static str, Run)> {
    let running = started(cfg);
    let editor = apply(
        running.clone(),
        model(vec![call("e", "get_draft", json!({}))]),
        cfg,
    )
    .run;
    let owner = apply(
        running.clone(),
        model(vec![call("o", "ask_me", json!({}))]),
        cfg,
    )
    .run;
    let budget = apply(running.clone(), Event::AdmitDenied { now_ms: 1 }, cfg).run;
    let done = apply(running.clone(), model(vec![]), cfg).run;
    let failed = apply(
        running.clone(),
        Event::ModelFailed {
            now_ms: 1,
            class: ErrorClass::Unknown,
            attempts: 0,
        },
        cfg,
    )
    .run;
    let cancelled = apply(running.clone(), Event::Cancel { now_ms: 1 }, cfg).run;
    vec![
        ("queued", run()),
        ("running", running),
        ("awaiting_client_tool", editor),
        ("awaiting_owner", owner),
        ("budget_stopped", budget),
        ("done", done),
        ("failed", failed),
        ("cancelled", cancelled),
    ]
}

#[test]
fn cancel_is_legal_in_every_state_and_always_ends_cancelled_or_stays_terminal() {
    let cfg = config();
    for (name, current) in run_in_every_state(&cfg) {
        assert_eq!(current.state.name(), name);
        let was_terminal = current.state.is_terminal();
        let before = current.state.clone();
        let stepped = apply(current, Event::Cancel { now_ms: 99 }, &cfg);
        if was_terminal {
            assert_eq!(
                stepped.run.state, before,
                "{name}: terminal states stay as they were"
            );
            assert!(stepped.effects.is_empty(), "{name}: nothing more to do");
        } else {
            assert_eq!(stepped.run.state, RunState::Cancelled, "{name}");
            assert_eq!(
                stepped.effects,
                vec![Effect::Stop {
                    reason: StopReason::Cancelled
                }],
                "{name}"
            );
            assert!(
                stepped.run.pending.is_empty() && !stepped.run.awaiting_model,
                "{name}"
            );
        }
    }
}

#[test]
fn events_after_the_run_ended_are_ignored() {
    let cfg = config();
    let done = apply(started(&cfg), model(vec![]), &cfg).run;
    let late = apply(done.clone(), result("c1", ok(1)), &cfg);
    assert_eq!(late.run, done);
    assert!(late.effects.is_empty());
}

#[test]
fn illegal_events_are_refused_without_changing_anything() {
    let cfg = config();
    assert!(matches!(
        step(
            started(&cfg),
            Event::Start {
                now_ms: 1,
                outside_text: false
            },
            &cfg
        ),
        Err(Reject::Illegal { .. })
    ));
    assert!(matches!(
        step(run(), model(vec![]), &cfg),
        Err(Reject::Illegal { .. })
    ));
    assert!(matches!(
        step(started(&cfg), Event::BudgetRaised { now_ms: 1 }, &cfg),
        Err(Reject::Illegal { .. })
    ));
    let editor = apply(
        started(&cfg),
        model(vec![call("e", "get_draft", json!({}))]),
        &cfg,
    )
    .run;
    assert!(matches!(
        step(editor.clone(), result("nope", ok(1)), &cfg),
        Err(Reject::UnknownCall(_))
    ));
    assert!(matches!(
        step(editor, model(vec![]), &cfg),
        Err(Reject::Illegal { .. })
    ));
}

#[test]
fn a_model_step_nobody_asked_for_is_refused() {
    let cfg = config();
    let waiting = apply(started(&cfg), Event::AdmitDenied { now_ms: 1 }, &cfg).run;
    assert!(matches!(
        step(
            waiting,
            Event::ModelFailed {
                now_ms: 2,
                class: ErrorClass::Unknown,
                attempts: 0,
            },
            &cfg
        ),
        Err(Reject::NotAwaitingModel)
    ));
}

#[test]
fn a_tool_result_cannot_answer_a_call_still_waiting_for_the_owner() {
    let cfg = config();
    let waiting = apply(
        started(&cfg),
        model(vec![call("o", "ask_me", json!({}))]),
        &cfg,
    )
    .run;
    assert!(matches!(
        step(waiting, result("o", ok(1)), &cfg),
        Err(Reject::UnknownCall(_))
    ));
}

#[test]
fn a_call_that_cannot_work_is_answered_to_the_model_before_the_owner_is_asked() {
    let cfg = config();
    let waiting = apply(
        started(&cfg),
        model(vec![call("o", "ask_me", json!({}))]),
        &cfg,
    )
    .run;
    let invalid = ToolOutcome::Err {
        class: ToolErrorClass::InvalidInput,
        failure: 0,
    };
    let answered = apply(waiting.clone(), result("o", invalid), &cfg);
    assert_eq!(
        answered.effects,
        vec![Effect::CallModel {
            step: 2,
            nudge: None
        }]
    );
    // Any other failure still has to wait for the owner's yes, so a failure cannot stand in for an Allow.
    let failed = ToolOutcome::Err {
        class: ToolErrorClass::Failed,
        failure: 0,
    };
    assert!(matches!(
        step(waiting, result("o", failed), &cfg),
        Err(Reject::UnknownCall(_))
    ));
}

#[test]
fn reusing_a_call_id_in_one_step_is_refused() {
    let cfg = config();
    let twice = vec![
        call("c1", "read_post", json!({"a": 1})),
        call("c1", "read_post", json!({"a": 2})),
    ];
    assert!(matches!(
        step(started(&cfg), model(twice), &cfg),
        Err(Reject::DuplicateCall(_))
    ));
}

#[test]
fn replaying_the_log_reproduces_the_live_run_and_its_effects() {
    let cfg = config();
    let events = vec![
        Event::Start {
            now_ms: 0,
            outside_text: false,
        },
        model(vec![
            call("a", "read_post", json!({"slug": "x"})),
            call("b", "get_draft", json!({})),
        ]),
        result("a", ok(1)),
        result("b", ok(2)),
        model(vec![call("c", "propose_edit", json!({"range": 1}))]),
        result(
            "c",
            ToolOutcome::Ok {
                result_hash: 3,
                new_artifact: true,
                proposal_range: Some(11),
                outside_text: false,
                spent: Default::default(),
            },
        ),
        model(vec![]),
    ];
    let mut live = run();
    let mut live_effects = Vec::new();
    for event in &events {
        let stepped = apply(live, event.clone(), &cfg);
        live = stepped.run;
        live_effects.extend(stepped.effects);
    }
    let (replayed, replayed_effects) = fold(run(), &events, &cfg).expect("replay succeeds");
    assert_eq!(replayed, live);
    assert_eq!(replayed_effects, live_effects);
    assert_eq!(live.state, RunState::Done);
}

#[test]
fn events_round_trip_through_json_so_the_log_can_store_them() {
    let event = model(vec![call("a", "read_post", json!({"slug": "x"}))]);
    let text = serde_json::to_string(&event).expect("serialises");
    assert_eq!(serde_json::from_str::<Event>(&text).expect("parses"), event);
}

#[test]
fn a_stagnation_stop_names_the_pattern() {
    let cfg = config();
    let mut current = started(&cfg);
    let mut reason = None;
    for index in 0..6 {
        let id = format!("c{index}");
        let stepped = apply(
            current,
            model(vec![call(&id, "read_post", json!({"slug": "same"}))]),
            &cfg,
        );
        if let Some(Effect::Stop { reason: r }) = stepped.effects.first() {
            reason = Some(r.clone());
            break;
        }
        current = apply(stepped.run, result(&id, ok(1)), &cfg).run;
    }
    assert!(matches!(
        reason,
        Some(StopReason::Stagnation {
            pattern: Pattern::RepeatedCall { .. }
        })
    ));
}

// Property: whatever order events arrive in, the invariants hold and terminal states never come back to life.

fn arbitrary_event() -> impl Strategy<Value = Event> {
    let ids = prop::sample::select(vec!["c1", "c2", "c3"]);
    let tools = prop::sample::select(vec![
        "get_draft",
        "read_post",
        "ask_me",
        "propose_edit",
        "nope",
    ]);
    let now = 0u64..500;
    prop_oneof![
        now.clone().prop_map(|now_ms| Event::Start {
            now_ms,
            outside_text: false
        }),
        (
            now.clone(),
            prop::collection::vec((ids.clone(), tools, 0u8..3), 0..3)
        )
            .prop_map(|(now_ms, calls)| Event::ModelFinished {
                now_ms,
                usage: Usage {
                    input_tokens: 50,
                    output_tokens: 10,
                    cost_micros: 500,
                    ..Usage::default()
                },
                calls: calls
                    .into_iter()
                    .map(|(id, name, arg)| call(id, name, json!({"a": arg})))
                    .collect(),
                attempts: 0,
                unmade_change: false,
            }),
        now.clone().prop_map(|now_ms| Event::ModelFailed {
            now_ms,
            class: ErrorClass::Transient,
            attempts: 0,
        }),
        now.clone().prop_map(|now_ms| Event::AdmitDenied { now_ms }),
        now.clone()
            .prop_map(|now_ms| Event::BudgetRaised { now_ms }),
        (now.clone(), ids.clone(), any::<bool>()).prop_map(|(now_ms, id, good)| {
            Event::ToolResult {
                now_ms,
                call: CallId::new(id).expect("valid"),
                outcome: if good {
                    ok(u64::from(now_ms as u32 % 4))
                } else {
                    ToolOutcome::Err {
                        class: ToolErrorClass::Failed,
                        failure: 0,
                    }
                },
            }
        }),
        (now.clone(), ids, any::<bool>()).prop_map(|(now_ms, id, approve)| Event::OwnerDecision {
            now_ms,
            call: CallId::new(id).expect("valid"),
            approve,
            edited: None,
        }),
        now.clone().prop_map(|now_ms| Event::Tick { now_ms }),
        now.clone().prop_map(|now_ms| Event::Cancel { now_ms }),
        now.clone().prop_map(|now_ms| Event::Pause { now_ms }),
        now.clone().prop_map(|now_ms| Event::Resume { now_ms }),
        now.prop_map(|now_ms| Event::OwnerSaid { now_ms }),
    ]
}

fn check_invariants(run: &Run) {
    if run.state.is_terminal() {
        assert!(
            run.pending.is_empty(),
            "terminal run has pending calls: {run:?}"
        );
        assert!(
            !run.awaiting_model,
            "terminal run awaits the model: {run:?}"
        );
    }
    if run.awaiting_model {
        assert!(
            matches!(run.state, RunState::Running | RunState::Paused),
            "awaiting the model but not running: {run:?}"
        );
        assert!(
            run.pending.is_empty(),
            "awaiting the model with tools pending: {run:?}"
        );
    }
    // The clock is stopped exactly while the run stands still, and work is withheld only while it is paused.
    assert_eq!(
        run.paused_at.is_some(),
        run.stands_still(),
        "the clock does not match the state: {run:?}"
    );
    assert!(
        run.held.is_empty() || run.state == RunState::Paused,
        "not paused but holding something back: {run:?}"
    );
    match run.state {
        RunState::AwaitingOwner => {
            assert!(run.pending.values().any(|p| p.waiting == Waiting::Owner))
        }
        RunState::AwaitingClientTool => {
            assert!(run.pending.values().any(|p| p.waiting == Waiting::Client))
        }
        RunState::BudgetStopped | RunState::Queued => {
            assert!(run.pending.is_empty() && !run.awaiting_model)
        }
        _ => {}
    }
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(512))]

    #[test]
    fn no_event_order_breaks_the_invariants(events in prop::collection::vec(arbitrary_event(), 0..40)) {
        let cfg = config();
        let mut current = run();
        for event in events {
            let was_terminal = current.state.is_terminal();
            let before = current.state.clone();
            match step(current.clone(), event, &cfg) {
                Ok(stepped) => {
                    if was_terminal {
                        prop_assert_eq!(&stepped.run.state, &before);
                    }
                    check_invariants(&stepped.run);
                    current = stepped.run;
                }
                Err(_) => {
                    // A refused event must leave the caller's run untouched; the driver keeps its own copy.
                    check_invariants(&current);
                }
            }
        }
    }
}

// ── Pause and resume ─────────────────────────────────────────────────────────────────────────────────────────────

fn pause_at(now_ms: u64) -> Event {
    Event::Pause { now_ms }
}

fn resume_at(now_ms: u64) -> Event {
    Event::Resume { now_ms }
}

#[test]
fn pausing_a_working_run_holds_it_and_says_so() {
    let cfg = config();
    let c = call("c1", "read_post", json!({"slug": "a"}));
    let working = apply(started(&cfg), model(vec![c]), &cfg).run;
    let paused = apply(working, pause_at(30), &cfg);
    assert_eq!(paused.run.state, RunState::Paused);
    assert_eq!(paused.effects, vec![Effect::Hold]);
}

#[test]
fn a_tool_finishing_while_paused_is_taken_but_the_next_model_call_waits_for_resume() {
    let cfg = config();
    let c = call("c1", "read_post", json!({"slug": "a"}));
    let working = apply(started(&cfg), model(vec![c]), &cfg).run;
    let paused = apply(working, pause_at(30), &cfg).run;

    let finished = apply(paused, result("c1", ok(1)), &cfg);
    assert_eq!(finished.run.state, RunState::Paused);
    assert!(finished.run.pending.is_empty(), "the result was taken");
    assert!(finished.effects.is_empty(), "nothing new started");

    let resumed = apply(finished.run, resume_at(100), &cfg);
    assert_eq!(resumed.run.state, RunState::Running);
    assert_eq!(
        resumed.effects,
        vec![
            Effect::Release,
            Effect::CallModel {
                step: 2,
                nudge: None
            }
        ]
    );
}

#[test]
fn a_model_answer_arriving_while_paused_holds_its_tools_until_resume() {
    let cfg = config();
    let paused = apply(started(&cfg), pause_at(5), &cfg).run;
    let c = call("c1", "read_post", json!({"slug": "a"}));

    let answered = apply(paused, model(vec![c.clone()]), &cfg);
    assert_eq!(answered.run.state, RunState::Paused);
    assert!(answered.effects.is_empty());
    assert_eq!(answered.run.pending.len(), 1, "the call is on record");

    let resumed = apply(answered.run, resume_at(50), &cfg);
    assert_eq!(
        resumed.effects,
        vec![
            Effect::Release,
            Effect::RunTool {
                call: c,
                site: Site::Server
            }
        ]
    );
}

#[test]
fn a_change_waiting_for_the_owner_is_asked_about_only_after_resume() {
    let cfg = config();
    let paused = apply(started(&cfg), pause_at(5), &cfg).run;
    let c = call("c1", "ask_me", json!({}));

    let answered = apply(paused, model(vec![c.clone()]), &cfg);
    assert!(answered.effects.is_empty(), "no card while paused");

    let resumed = apply(answered.run, resume_at(50), &cfg);
    assert_eq!(resumed.run.state, RunState::AwaitingOwner);
    assert_eq!(
        resumed.effects,
        vec![Effect::Release, Effect::RequestOwner { call: c }]
    );
}

#[test]
fn time_spent_paused_does_not_count_against_the_wall_clock() {
    let cfg = config_with(Limits {
        max_wall_ms: 1_000,
        ..Limits::default()
    });
    let c = call("c1", "read_post", json!({}));
    let working = apply(started(&cfg), model(vec![c]), &cfg).run;
    let paused = apply(working, pause_at(100), &cfg).run;

    // Ten times the limit passes while paused: still no stop.
    let ticked = apply(paused, Event::Tick { now_ms: 10_000 }, &cfg);
    assert_eq!(ticked.run.state, RunState::Paused);

    let resumed = apply(ticked.run, resume_at(10_100), &cfg).run;
    assert_eq!(resumed.paused_ms, 10_000);
    assert_eq!(resumed.elapsed(10_100), 100);
    let late = apply(resumed, Event::Tick { now_ms: 11_200 }, &cfg);
    assert_eq!(
        late.run.worked_ms, 1_200,
        "what it took leaves out the pause"
    );
    let after = apply(late.run.clone(), Event::Tick { now_ms: 60_000 }, &cfg).run;
    assert_eq!(
        after.worked_ms, 1_200,
        "a run that is over takes no more time"
    );
    assert_eq!(
        late.run.state,
        RunState::Failed(Failure::Stopped {
            reason: StopReason::WallTime
        })
    );
}

#[test]
fn a_card_the_owner_answers_an_hour_later_still_works_and_the_wait_is_not_the_runs_time() {
    let cfg = config_with(Limits {
        max_wall_ms: 1_000,
        ..Limits::default()
    });
    let asked = apply(
        started(&cfg),
        model(vec![call("c1", "ask_me", json!({}))]),
        &cfg,
    )
    .run;
    assert_eq!(asked.state, RunState::AwaitingOwner);
    let asked_at = asked.paused_at.expect("the clock stopped");

    let hour = asked_at + 3_600_000;
    let ticked = apply(asked, Event::Tick { now_ms: hour }, &cfg);
    assert_eq!(ticked.run.state, RunState::AwaitingOwner);

    let answered = apply(
        ticked.run,
        Event::OwnerDecision {
            now_ms: hour,
            call: CallId::new("c1").expect("a call id"),
            approve: false,
            edited: None,
        },
        &cfg,
    );
    assert_eq!(answered.run.state, RunState::Running);
    assert_eq!(answered.run.elapsed(hour), asked_at);
}

#[test]
fn stop_ends_a_paused_run_and_drops_what_was_held() {
    let cfg = config();
    let paused = apply(started(&cfg), pause_at(5), &cfg).run;
    let c = call("c1", "read_post", json!({}));
    let held = apply(paused, model(vec![c]), &cfg).run;
    assert!(!held.held.is_empty());

    let stopped = apply(held, Event::Cancel { now_ms: 9 }, &cfg);
    assert_eq!(stopped.run.state, RunState::Cancelled);
    assert!(stopped.run.held.is_empty() && stopped.run.pending.is_empty());
}

#[test]
fn pause_is_refused_unless_the_run_is_working_and_resume_unless_it_is_paused() {
    let cfg = config();
    assert!(step(run(), pause_at(1), &cfg).is_err(), "not started");
    let working = started(&cfg);
    assert!(
        step(working.clone(), resume_at(2), &cfg).is_err(),
        "not paused"
    );
    let paused = apply(working, pause_at(3), &cfg).run;
    assert!(
        step(paused.clone(), pause_at(4), &cfg).is_err(),
        "already paused"
    );
    let denied = apply(started(&cfg), Event::AdmitDenied { now_ms: 5 }, &cfg).run;
    assert_eq!(denied.state, RunState::BudgetStopped);
    assert!(
        step(denied, pause_at(6), &cfg).is_err(),
        "waiting on the cap, not on the owner"
    );
}

#[test]
fn a_budget_refusal_while_paused_ends_the_pause() {
    let cfg = config();
    let paused = apply(started(&cfg), pause_at(5), &cfg).run;
    let denied = apply(paused, Event::AdmitDenied { now_ms: 8 }, &cfg);
    assert_eq!(denied.run.state, RunState::BudgetStopped);
    assert_eq!(denied.effects, vec![Effect::Suspend]);
    assert_eq!(
        denied.run.elapsed(100),
        5,
        "the clock stays stopped from the pause on"
    );
}

#[test]
fn replaying_a_log_with_a_pause_gives_the_same_run() {
    let cfg = config();
    let c = call("c1", "read_post", json!({"slug": "a"}));
    let events = vec![
        Event::Start {
            now_ms: 0,
            outside_text: false,
        },
        model(vec![c]),
        pause_at(30),
        result("c1", ok(1)),
        resume_at(90),
    ];
    let (replayed, effects) = fold(run(), &events, &cfg).expect("legal log");
    assert_eq!(replayed.state, RunState::Running);
    assert_eq!(
        effects.last(),
        Some(&Effect::CallModel {
            step: 2,
            nudge: None
        })
    );
}

#[test]
fn a_give_up_call_ends_the_run_with_its_own_reason_and_drops_the_other_calls() {
    let cfg = config_with(Limits::default());
    let stepped = apply(
        started(&cfg),
        model(vec![
            call("c1", "read_post", json!({"slug": "a"})),
            call(
                "c2",
                "give_up",
                json!({"reason": "  No tool can read that file.  "}),
            ),
        ]),
        &cfg,
    );
    let reason = StopReason::GaveUp {
        reason: "No tool can read that file.".to_owned(),
    };
    assert_eq!(
        stepped.effects,
        vec![Effect::Stop {
            reason: reason.clone()
        }]
    );
    assert_eq!(
        stepped.run.state,
        RunState::Failed(Failure::Stopped { reason })
    );
}

#[test]
fn a_give_up_without_a_reason_still_says_something_and_a_long_one_is_capped() {
    assert_eq!(
        crate::give_up_reason(&json!({})),
        "The assistant stopped without giving a reason."
    );
    let long = "x".repeat(2_000);
    assert_eq!(
        crate::give_up_reason(&json!({ "reason": long }))
            .chars()
            .count(),
        crate::stop::GIVE_UP_REASON_MAX_CHARS
    );
}

/// One step whose single call to `read_post` fails with what `failure` hashes to.
fn a_failing_step(run: Run, index: usize, failure: u64, cfg: &Config) -> Run {
    let id = format!("f{index}");
    let asked = apply(
        run,
        model(vec![call(&id, "read_post", json!({ "n": index }))]),
        cfg,
    );
    let outcome = ToolOutcome::Err {
        class: ToolErrorClass::Failed,
        failure,
    };
    apply(asked.run, result(&id, outcome), cfg).run
}

/// One step that works, so the count of failures in a row starts again.
fn a_working_step(run: Run, index: usize, cfg: &Config) -> Run {
    let id = format!("w{index}");
    let asked = apply(
        run,
        model(vec![call(&id, "read_post", json!({ "w": index }))]),
        cfg,
    );
    apply(asked.run, result(&id, ok(100 + index as u64)), cfg).run
}

#[test]
fn the_same_failure_three_times_stops_the_run_even_with_successes_between() {
    let cfg = config();
    let mut current = started(&cfg);
    for round in 0..2 {
        current = a_failing_step(current, round, 7, &cfg);
        current = a_working_step(current, round, &cfg);
        assert!(!current.state.is_terminal(), "stopped too early at {round}");
    }
    current = a_failing_step(current, 2, 7, &cfg);
    assert_eq!(
        current.state,
        RunState::Failed(Failure::Stopped {
            reason: StopReason::RepeatedFailure {
                tool: "read_post".into()
            }
        })
    );
}

#[test]
fn three_different_failures_of_one_tool_are_not_the_same_failure() {
    let cfg = config();
    let mut current = started(&cfg);
    for (index, failure) in [1, 2, 3].into_iter().enumerate() {
        current = a_failing_step(current, index, failure, &cfg);
        current = a_working_step(current, index, &cfg);
    }
    assert!(!current.state.is_terminal());
}

#[test]
fn a_run_counts_the_model_calls_each_step_took_including_the_one_that_failed() {
    let cfg = config();
    let finished = Event::ModelFinished {
        now_ms: 10,
        usage: Usage::default(),
        calls: vec![call("c1", "read_post", json!({}))],
        attempts: 3,
        unmade_change: false,
    };
    let asked = apply(started(&cfg), finished, &cfg);
    let answered = apply(asked.run, result("c1", ok(1)), &cfg);
    let failed = Event::ModelFailed {
        now_ms: 20,
        class: ErrorClass::Transient,
        attempts: 2,
    };
    assert_eq!(apply(answered.run, failed, &cfg).run.wire_attempts, 5);
}

#[test]
fn a_log_written_before_attempts_were_counted_still_reads() {
    let event: Event = serde_json::from_value(json!({
        "event": "model_failed", "now_ms": 1, "class": "transient"
    }))
    .expect("an old event decodes");
    assert_eq!(
        event,
        Event::ModelFailed {
            now_ms: 1,
            class: ErrorClass::Transient,
            attempts: 0
        }
    );
}
