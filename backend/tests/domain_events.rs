//! The events outbox against a real Postgres (migration 0092): cursors, retries after a failure, trimming, and the
//! first consumer that turns run events into tray notifications.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_run_index.rs`.

mod support;

use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use genuine_dev::error::AppError;
use genuine_dev::infra::agent::run_index::{self, Audience};
use genuine_dev::infra::agent::run_notices::{FAILED_KIND, READERS_KIND, RunNotices, WAITING_KIND};
use genuine_dev::infra::events::{self, Consumer, Event};
use genuine_dev::infra::notifications::NotificationHub;
use serde_json::json;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use support::fresh_database;

/// Fails its first `failures` events, then handles everything it is given, counting what it handled.
struct Counting {
    handled: AtomicUsize,
    failures_left: AtomicUsize,
}

impl Counting {
    fn new(failures: usize) -> Self {
        Self {
            handled: AtomicUsize::new(0),
            failures_left: AtomicUsize::new(failures),
        }
    }
}

impl Consumer for Counting {
    fn name(&self) -> &'static str {
        "test.counting"
    }

    fn wants(&self, kind: &str) -> bool {
        kind.starts_with("test.")
    }

    async fn handle(&self, _event: &Event) -> Result<(), AppError> {
        if self
            .failures_left
            .try_update(Ordering::SeqCst, Ordering::SeqCst, |n| n.checked_sub(1))
            .is_ok()
        {
            return Err(AppError::Validation("a handler that fails once".into()));
        }
        self.handled.fetch_add(1, Ordering::SeqCst);
        Ok(())
    }
}

/// An event that is already old enough to be read.
async fn settled_event(pool: &PgPool, kind: &str, age_days: i32) {
    sqlx::query(
        "insert into domain_events (kind, at) values ($1, now() - make_interval(days => $2))",
    )
    .bind(kind)
    .bind(age_days)
    .execute(pool)
    .await
    .expect("event");
}

#[tokio::test]
async fn a_consumer_reads_each_event_once_in_order_and_skips_kinds_it_does_not_want() {
    let pool = fresh_database().await;
    for kind in ["test.a", "other.b", "test.c"] {
        settled_event(&pool, kind, 1).await;
    }
    let consumer = Counting::new(0);

    assert_eq!(
        events::deliver_pending(&pool, &consumer)
            .await
            .expect("pass"),
        3
    );
    assert_eq!(consumer.handled.load(Ordering::SeqCst), 2);
    assert_eq!(
        events::deliver_pending(&pool, &consumer)
            .await
            .expect("pass"),
        0
    );
    assert_eq!(consumer.handled.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn a_failing_event_is_handed_over_again_and_nothing_after_it_is_skipped() {
    let pool = fresh_database().await;
    for kind in ["test.one", "test.two"] {
        settled_event(&pool, kind, 1).await;
    }
    let consumer = Counting::new(1);

    assert!(events::deliver_pending(&pool, &consumer).await.is_err());
    assert_eq!(consumer.handled.load(Ordering::SeqCst), 0);

    assert_eq!(
        events::deliver_pending(&pool, &consumer)
            .await
            .expect("pass"),
        2
    );
    assert_eq!(consumer.handled.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn an_event_that_was_only_just_written_waits_until_it_has_settled() {
    let pool = fresh_database().await;
    events::append(&pool, "test.fresh", None, json!({}))
        .await
        .expect("append");
    let consumer = Counting::new(0);

    assert_eq!(
        events::deliver_pending(&pool, &consumer)
            .await
            .expect("pass"),
        0
    );
    tokio::time::sleep(Duration::from_millis(2_200)).await;
    assert_eq!(
        events::deliver_pending(&pool, &consumer)
            .await
            .expect("pass"),
        1
    );
}

#[tokio::test]
async fn an_event_cannot_be_edited_and_trimming_keeps_what_a_consumer_has_not_read() {
    let pool = fresh_database().await;
    settled_event(&pool, "test.read", 40).await;
    settled_event(&pool, "test.also_read", 40).await;
    let consumer = Counting::new(0);
    assert_eq!(
        events::trim(&pool, 30).await.expect("trim"),
        0,
        "nothing goes while no consumer has run"
    );
    events::deliver_pending(&pool, &consumer)
        .await
        .expect("pass");
    settled_event(&pool, "test.newer", 40).await;

    let edited = sqlx::query("update domain_events set kind = 'x'")
        .execute(&pool)
        .await;
    assert!(edited.is_err(), "events are facts, never edited");

    let removed = events::trim(&pool, 30).await.expect("trim");
    assert_eq!(
        removed, 2,
        "the two the consumer read go; the newer one stays"
    );
}

async fn tray_kinds(pool: &PgPool) -> Vec<String> {
    sqlx::query_scalar("select kind from notifications order by created_at")
        .fetch_all(pool)
        .await
        .expect("notifications")
}

#[tokio::test]
async fn the_owner_hears_once_that_a_run_waits_and_whenever_one_fails_but_never_about_a_guests_run()
{
    let pool = fresh_database().await;
    let notices = RunNotices::new(pool.clone(), NotificationHub::new());
    let (waiting, failing, guest) = (Uuid::now_v7(), Uuid::now_v7(), Uuid::now_v7());
    let owner = Some(Uuid::now_v7());
    run_index::register(&pool, waiting, Audience::Admin, owner, None)
        .await
        .expect("register");
    run_index::register(&pool, failing, Audience::Admin, owner, None)
        .await
        .expect("register");
    run_index::register(&pool, guest, Audience::Guest, None, None)
        .await
        .expect("register");
    for run in [waiting, waiting, guest] {
        let audience = if run == guest { "guest" } else { "admin" };
        events::append(
            &pool,
            run_index::RUN_NEEDS_OWNER,
            Some(run),
            json!({ "audience": audience, "tool": "posts.edit" }),
        )
        .await
        .expect("append");
    }
    run_index::finish(&pool, failing, "failed", None)
        .await
        .expect("finish");
    run_index::finish(&pool, guest, "failed", None)
        .await
        .expect("finish");
    run_index::finish(&pool, waiting, "finished", None)
        .await
        .expect("finish");
    tokio::time::sleep(Duration::from_millis(2_200)).await;

    events::deliver_pending(&pool, &notices)
        .await
        .expect("pass");

    assert_eq!(
        tray_kinds(&pool).await,
        vec![WAITING_KIND.to_owned(), FAILED_KIND.to_owned()]
    );
}

/// A reader's question that ended as `ending`, told to the notices as the outbox would.
async fn readers_question(pool: &PgPool, notices: &RunNotices, ending: &str) {
    let run = Uuid::now_v7();
    run_index::register(pool, run, Audience::Guest, None, None)
        .await
        .expect("register");
    run_index::finish(pool, run, ending, None)
        .await
        .expect("finish");
    if ending == "failed" {
        let failed = Event {
            id: 0,
            at: OffsetDateTime::now_utc(),
            kind: run_index::RUN_FAILED.to_owned(),
            aggregate_id: Some(run),
            payload: json!({ "audience": "guest" }),
        };
        notices.handle(&failed).await.expect("handled");
    }
}

#[tokio::test]
async fn readers_questions_that_keep_failing_are_told_once_until_one_is_answered_again() {
    let pool = fresh_database().await;
    let notices = RunNotices::new(pool.clone(), NotificationHub::new());

    for ending in ["failed", "failed", "finished", "failed", "failed"] {
        readers_question(&pool, &notices, ending).await;
    }
    assert!(tray_kinds(&pool).await.is_empty(), "never three in a row");

    readers_question(&pool, &notices, "failed").await;
    readers_question(&pool, &notices, "failed").await;
    assert_eq!(tray_kinds(&pool).await, [READERS_KIND], "told once");

    for ending in ["finished", "failed", "failed", "failed"] {
        readers_question(&pool, &notices, ending).await;
    }
    assert_eq!(tray_kinds(&pool).await, [READERS_KIND, READERS_KIND]);
}
