//! The history of changes (docs/AGENT-PLAN.md §56) against a real Postgres: one line per run that changed something, the
//! latest first, an undo is not a change of its own, and a page goes on exactly where the one before it ended.

mod support;

use genuine_dev::infra::agent::journal;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

/// Journals one change by `run`, made `minutes` ago.
async fn change(pool: &PgPool, run: Uuid, minutes: i32) -> Uuid {
    let id = journal::record(
        pool,
        run,
        "docs.replace_text",
        ("document", "wal"),
        &json!({ "text": "old" }),
        &json!({ "text": "new" }),
    )
    .await
    .expect("journaled");
    sqlx::query(
        "update action_journal set created_at = now() - make_interval(mins => $2) where id = $1",
    )
    .bind(id)
    .bind(minutes)
    .execute(pool)
    .await
    .expect("dated");
    id
}

#[tokio::test]
async fn a_run_is_listed_once_with_its_changes_and_without_its_undos() {
    let pool = fresh_database().await;
    let (older, newer) = (Uuid::now_v7(), Uuid::now_v7());
    change(&pool, older, 60).await;
    let taken_back = change(&pool, older, 50).await;
    change(&pool, newer, 10).await;
    let entry = journal::get(&pool, taken_back)
        .await
        .expect("read")
        .expect("there");
    journal::mark_undone(&pool, &entry, None, None)
        .await
        .expect("undone");

    let runs = journal::changed_runs(&pool, None).await.expect("listed");

    let seen: Vec<_> = runs.iter().map(|run| (run.run, run.changes)).collect();
    assert_eq!(seen, [(newer, 1), (older, 2)]);
}

#[tokio::test]
async fn the_next_page_starts_after_the_last_line_even_when_two_runs_share_a_time() {
    let pool = fresh_database().await;
    for _ in 0..=journal::RUNS_PAGE {
        change(&pool, Uuid::now_v7(), 0).await;
    }
    sqlx::query("update action_journal set created_at = '2026-12-22T10:00:00Z'")
        .execute(&pool)
        .await
        .expect("same time");

    let first = journal::changed_runs(&pool, None)
        .await
        .expect("first page");
    let last = first.last().expect("a full page");
    let second = journal::changed_runs(&pool, Some((last.last_at, last.run)))
        .await
        .expect("second page");

    assert_eq!(first.len() as i64, journal::RUNS_PAGE);
    assert_eq!(second.len(), 1);
    assert!(first.iter().all(|run| run.run != second[0].run));
}
