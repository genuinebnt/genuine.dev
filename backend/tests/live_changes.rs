//! What the assistant changes is announced to open admin pages, against a real Postgres: the triggers on the action journal
//! and the stored proposals, and the listener that forwards their notices to the admin WebSocket's hub.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use std::time::Duration;

use genuine_dev::infra::agent::journal;
use genuine_dev::infra::live_changes;
use genuine_dev::infra::notifications::{NotificationEvent, NotificationHub};
use serde_json::json;
use sqlx::{ConnectOptions, PgPool};
use support::fresh_database;
use tokio::sync::broadcast::Receiver;
use uuid::Uuid;

/// The listener's own connection to the database `pool` is on, up and listening.
async fn listening(pool: &PgPool) -> Receiver<NotificationEvent> {
    let options = pool.connect_options();
    let url = options.to_url_lossy().to_string();
    let hub = NotificationHub::new();
    let events = hub.subscribe();
    live_changes::spawn(url, hub);
    // `listen` has no signal of its own, so wait until Postgres sees it.
    for _ in 0..200 {
        let waiting: i64 = sqlx::query_scalar(
            "select count(*) from pg_stat_activity where datname = current_database() and query ilike 'listen%'",
        )
        .fetch_one(pool)
        .await
        .expect("pg_stat_activity");
        if waiting > 0 {
            return events;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    panic!("the listener never started");
}

async fn next_change(events: &mut Receiver<NotificationEvent>) -> (String, String, String) {
    let event = tokio::time::timeout(Duration::from_secs(5), events.recv())
        .await
        .expect("an announcement in time")
        .expect("an open hub");
    match event {
        NotificationEvent::Changed { tool, kind, id } => (tool, kind, id),
        other => panic!("unexpected event {other:?}"),
    }
}

#[tokio::test]
async fn a_change_the_assistant_makes_is_announced_and_so_is_its_undo() {
    let pool = fresh_database().await;
    let mut events = listening(&pool).await;

    let entry = journal::record(
        &pool,
        Uuid::now_v7(),
        "series.create",
        ("series", "queues"),
        &json!({}),
        &json!({}),
    )
    .await
    .expect("journal row");
    let made = (
        "series.create".to_owned(),
        "series".to_owned(),
        "queues".to_owned(),
    );
    assert_eq!(next_change(&mut events).await, made);

    let row = journal::get(&pool, entry).await.unwrap().expect("the row");
    journal::mark_undone(&pool, &row, None, None)
        .await
        .expect("undo");
    assert_eq!(next_change(&mut events).await, made);
}

#[tokio::test]
async fn a_proposal_left_in_the_inbox_is_announced() {
    let pool = fresh_database().await;
    let mut events = listening(&pool).await;

    sqlx::query(
        "insert into agent_proposals (id, source, kind, slug, payload) values ($1, 'mcp', 'replace_text', 'queues', '{}')",
    )
    .bind(Uuid::now_v7())
    .execute(&pool)
    .await
    .expect("proposal");

    let announced = (
        "inbox.proposal".to_owned(),
        "proposal".to_owned(),
        "queues".to_owned(),
    );
    assert_eq!(next_change(&mut events).await, announced);
}
