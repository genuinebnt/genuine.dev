//! A run's notes (docs/AGENT-PLAN.md §63 H2) against the real step log: they are read back from the log alone, so a run
//! that is picked up again by a fresh process has them, and one run never sees another's.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use agent_core::{CallId, Event, RunId, ToolCall, ToolName, ToolOutcome, Usage};
use agent_ports::{RunStore, StepRecord, ToolContext};
use genuine_dev::infra::agent::{run_notes, run_store};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn record(pool: &PgPool, run: Uuid, seq: u64, event: Event) {
    run_store(pool.clone())
        .append(
            RunId(run),
            StepRecord::from_event(seq, &event).expect("record"),
        )
        .await
        .expect("append");
}

async fn log_a_set(pool: &PgPool, run: Uuid, seq: u64, id: &str, args: Value, succeeded: bool) {
    let call = ToolCall {
        id: CallId::new(id).expect("call id"),
        tool: ToolName::new(run_notes::SET).expect("tool name"),
        args,
    };
    let asked = Event::ModelFinished {
        now_ms: 0,
        usage: Usage::default(),
        calls: vec![call.clone()],
        attempts: 0,
        unmade_change: false,
    };
    let answered = Event::ToolResult {
        now_ms: 0,
        call: call.id,
        outcome: if succeeded {
            ToolOutcome::Ok {
                result_hash: 0,
                new_artifact: false,
                proposal_range: None,
                outside_text: false,
                spent: Usage::default(),
            }
        } else {
            ToolOutcome::Err {
                class: agent_core::ToolErrorClass::Failed,
                failure: 0,
            }
        },
    };
    record(pool, run, seq, asked).await;
    record(pool, run, seq + 1, answered).await;
}

async fn call_tool(pool: &PgPool, run: Uuid, name: &str, args: Value) -> Result<Value, String> {
    let tools = run_notes::tools(pool).expect("tools");
    let tool = tools
        .iter()
        .find(|tool| tool.descriptor().name.as_str() == name)
        .expect("the tool is offered");
    let context = ToolContext::detached(
        RunId(run),
        CallId::new("now").expect("call id"),
        "key".to_owned(),
    );
    tool.call(context, args)
        .await
        .map(|output| output.content)
        .map_err(|error| error.message)
}

#[tokio::test]
async fn notes_set_before_a_restart_are_read_back_by_a_fresh_tool_set() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    record(
        &pool,
        run,
        0,
        Event::Start {
            now_ms: 0,
            outside_text: false,
        },
    )
    .await;
    log_a_set(
        &pool,
        run,
        1,
        "a",
        json!({ "key": "left", "value": ["post-3", "post-4"] }),
        true,
    )
    .await;
    log_a_set(
        &pool,
        run,
        3,
        "b",
        json!({ "key": "refused", "value": "never kept" }),
        false,
    )
    .await;

    let all = call_tool(&pool, run, run_notes::GET, json!({}))
        .await
        .expect("get");
    let one = call_tool(&pool, run, run_notes::GET, json!({ "key": "left" }))
        .await
        .expect("get");

    assert_eq!(all, json!({ "notes": { "left": ["post-3", "post-4"] } }));
    assert_eq!(one["value"], json!(["post-3", "post-4"]));
}

#[tokio::test]
async fn a_set_answers_with_every_note_as_it_will_stand_and_another_runs_notes_stay_apart() {
    let pool = fresh_database().await;
    let (run, other) = (Uuid::now_v7(), Uuid::now_v7());
    record(
        &pool,
        run,
        0,
        Event::Start {
            now_ms: 0,
            outside_text: false,
        },
    )
    .await;
    record(
        &pool,
        other,
        0,
        Event::Start {
            now_ms: 0,
            outside_text: false,
        },
    )
    .await;
    log_a_set(
        &pool,
        other,
        1,
        "x",
        json!({ "key": "theirs", "value": 1 }),
        true,
    )
    .await;
    log_a_set(
        &pool,
        run,
        1,
        "a",
        json!({ "key": "mine", "value": 1 }),
        true,
    )
    .await;

    let after = call_tool(
        &pool,
        run,
        run_notes::SET,
        json!({ "key": "next", "value": "two" }),
    )
    .await
    .expect("set");
    let refused = call_tool(
        &pool,
        run,
        run_notes::SET,
        json!({ "key": " ", "value": 1 }),
    )
    .await;

    assert_eq!(after, json!({ "notes": { "mine": 1, "next": "two" } }));
    assert!(refused.is_err(), "a blank key is refused");
}
