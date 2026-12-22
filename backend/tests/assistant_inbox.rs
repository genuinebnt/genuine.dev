//! The proposal inbox (docs/AGENT-PLAN.md §21) against a real Postgres: a change the assistant asked the owner to allow
//! shows in the list until the owner answers it, and only for runs that are still going.

mod support;

use agent_core::{CallId, Event, ToolCall, ToolName, Usage};
use agent_ports::StepRecord;
use genuine_dev::infra::agent::inbox::waiting;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn log(pool: &PgPool, run: Uuid, state: &str, events: &[Event]) {
    sqlx::query("insert into agent_runs (id, audience, state) values ($1, 'admin', $2)")
        .bind(run)
        .bind(state)
        .execute(pool)
        .await
        .expect("run");
    for (seq, event) in events.iter().enumerate() {
        let record = StepRecord::from_event(seq as u64, event).expect("record");
        sqlx::query("insert into agent_run_steps (run_id, seq, at_ms, kind, payload) values ($1, $2, $3, $4, $5)")
            .bind(run)
            .bind(seq as i64)
            .bind(record.at_ms as i64)
            .bind(&record.kind)
            .bind(&record.payload)
            .execute(pool)
            .await
            .expect("step");
    }
}

fn asks(call: &str, tool: &str) -> Event {
    Event::ModelFinished {
        now_ms: 1,
        usage: Usage::default(),
        calls: vec![ToolCall {
            id: CallId::new(call).expect("id"),
            tool: ToolName::new(tool).expect("tool"),
            args: json!({ "slug": "wal" }),
        }],
        attempts: 0,
    }
}

#[tokio::test]
async fn a_change_waits_in_the_inbox_until_it_is_answered_and_only_while_its_run_goes_on() {
    let pool = fresh_database().await;
    let (open, answered, over) = (Uuid::now_v7(), Uuid::now_v7(), Uuid::now_v7());
    log(
        &pool,
        open,
        "running",
        &[
            Event::Start {
                now_ms: 0,
                outside_text: false,
            },
            asks("a", "docs.replace_text"),
        ],
    )
    .await;
    log(
        &pool,
        answered,
        "running",
        &[
            Event::Start {
                now_ms: 0,
                outside_text: false,
            },
            asks("b", "docs.replace_text"),
            Event::OwnerDecision {
                now_ms: 2,
                call: CallId::new("b").expect("id"),
                approve: true,
                edited: None,
            },
        ],
    )
    .await;
    log(
        &pool,
        over,
        "stopped",
        &[
            Event::Start {
                now_ms: 0,
                outside_text: false,
            },
            asks("c", "docs.replace_text"),
        ],
    )
    .await;

    let found = waiting(&pool, |tool| tool == "docs.replace_text")
        .await
        .expect("inbox");
    assert_eq!(found.len(), 1);
    assert_eq!((found[0].run, found[0].call.as_str()), (open, "a"));
    assert_eq!(found[0].args["slug"], "wal");
    assert!(
        waiting(&pool, |_| false).await.expect("inbox").is_empty(),
        "a call that needs no yes is never in the inbox"
    );
}

#[tokio::test]
async fn a_change_a_saved_routine_asked_for_says_which_routine_it_came_from() {
    let pool = fresh_database().await;
    let (routine_run, chat_run) = (Uuid::now_v7(), Uuid::now_v7());
    for run in [routine_run, chat_run] {
        log(
            &pool,
            run,
            "running",
            &[
                Event::Start {
                    now_ms: 0,
                    outside_text: false,
                },
                asks("a", "docs.replace_text"),
            ],
        )
        .await;
    }
    let workflow: Uuid = sqlx::query_scalar(
        "insert into agent_workflows (name, definition, hash) values ('Monday check', '{}', 'h') returning id",
    )
    .fetch_one(&pool)
    .await
    .expect("routine");
    sqlx::query(
        "insert into agent_workflow_slots (workflow_id, key, trigger, due_at, version, run_ids)
         values ($1, 'k', 'manual', now(), 1, array[$2]::uuid[])",
    )
    .bind(workflow)
    .bind(routine_run)
    .execute(&pool)
    .await
    .expect("slot");

    let found = waiting(&pool, |_| true).await.expect("inbox");

    let of = |run: Uuid| found.iter().find(|item| item.run == run).expect("item");
    assert_eq!(of(routine_run).routine.as_deref(), Some("Monday check"));
    assert_eq!(of(chat_run).routine, None);
}

#[tokio::test]
async fn an_edit_to_a_post_that_is_live_is_marked_as_staged_rather_than_saved() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    log(
        &pool,
        run,
        "running",
        &[
            Event::Start {
                now_ms: 0,
                outside_text: false,
            },
            asks("a", "docs.replace_text"),
        ],
    )
    .await;
    let insert = "insert into documents (id, slug, kind, title, summary, body_markdown, body_html, status, published_at) values ($1, 'wal', 'post', 'WAL', '', 'x', '<p>x</p>', $2, now())";
    sqlx::query(insert)
        .bind(Uuid::now_v7())
        .bind("published")
        .execute(&pool)
        .await
        .expect("live post");

    let live = waiting(&pool, |_| true).await.expect("inbox");
    assert!(live[0].stages);

    sqlx::query("update documents set status = 'draft' where slug = 'wal'")
        .execute(&pool)
        .await
        .expect("back to draft");
    let draft = waiting(&pool, |_| true).await.expect("inbox");
    assert!(!draft[0].stages, "a draft is saved, not staged");
}
