//! Tool use counted from the run log against a real Postgres.

mod support;

use genuine_dev::infra::agent::journal;
use genuine_dev::infra::agent::run_index::{self, Audience};
use genuine_dev::infra::agent::tool_usage;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn step(
    pool: &PgPool,
    run: Uuid,
    seq: i64,
    kind: &str,
    payload: serde_json::Value,
    days_ago: i32,
) {
    sqlx::query(
        "insert into agent_run_steps (run_id, seq, at_ms, kind, payload, recorded_at) \
         values ($1, $2, 0, $3, $4, now() - make_interval(days => $5))",
    )
    .bind(run)
    .bind(seq)
    .bind(kind)
    .bind(payload)
    .bind(days_ago)
    .execute(pool)
    .await
    .expect("step");
}

fn asks_for(tools: &[&str]) -> serde_json::Value {
    let calls: Vec<_> = tools
        .iter()
        .enumerate()
        .map(|(n, tool)| json!({ "id": format!("c{n}"), "tool": tool, "args": {} }))
        .collect();
    json!({ "event": { "event": "model_finished", "now_ms": 0, "calls": calls }, "messages": [] })
}

#[tokio::test]
async fn counts_each_tool_asked_for_in_the_window_busiest_first_and_leaves_old_runs_out() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    run_index::register(&pool, run, Audience::Admin, None, None)
        .await
        .expect("register");
    step(
        &pool,
        run,
        0,
        "start",
        json!({ "event": { "event": "start", "now_ms": 0 }, "messages": [] }),
        0,
    )
    .await;
    step(
        &pool,
        run,
        1,
        "model_finished",
        asks_for(&["docs.list", "memory.remember"]),
        1,
    )
    .await;
    step(&pool, run, 2, "model_finished", asks_for(&["docs.list"]), 2).await;
    step(&pool, run, 3, "model_finished", asks_for(&[]), 2).await;
    step(
        &pool,
        run,
        4,
        "model_finished",
        asks_for(&["docs.list", "calendar.move_post"]),
        45,
    )
    .await;

    let used = tool_usage::lately(&pool).await.expect("usage");

    let counts: Vec<(&str, i64)> = used.iter().map(|u| (u.tool.as_str(), u.calls)).collect();
    assert_eq!(counts, vec![("docs.list", 2), ("memory.remember", 1)]);
}

async fn change(
    pool: &PgPool,
    tool: &str,
    state: &str,
    parent: Option<Uuid>,
    days_ago: i32,
) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into action_journal (id, run_id, actor, tool, target_kind, target_id, before, after, state, parent_id, created_at) \
         values ($1, null, 'assistant', $2, 'document', 'epochs', '{}', '{}', $3, $4, now() - make_interval(days => $5))",
    )
    .bind(id)
    .bind(tool)
    .bind(state)
    .bind(parent)
    .bind(days_ago)
    .execute(pool)
    .await
    .expect("change");
    id
}

#[tokio::test]
async fn the_journal_lists_the_assistants_own_changes_in_the_window_and_leaves_out_the_undo_rows() {
    let pool = fresh_database().await;
    let undone = change(&pool, "tags.merge", "undone", None, 2).await;
    change(&pool, "tags.merge", "applied", Some(undone), 2).await;
    change(&pool, "docs.set_status", "applied", None, 1).await;
    change(&pool, "settings.set_theme", "applied", None, 40).await;

    let lines = journal::recent(&pool, 7).await.expect("recent");

    let seen: Vec<(&str, &str)> = lines
        .iter()
        .map(|line| (line.tool.as_str(), line.state.as_str()))
        .collect();
    assert_eq!(
        seen,
        vec![("docs.set_status", "applied"), ("tags.merge", "undone")]
    );
}
