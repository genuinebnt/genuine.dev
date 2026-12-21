//! The owner's note on the next newsletter digest against a real Postgres: it rides on exactly one digest, and a
//! digest nobody receives does not use it up.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use genuine_dev::domain::{DigestCadence, DigestNote, DigestSettings};
use genuine_dev::infra::digest::{load_note, pending_note, save_note, save_settings, send_due};
use sqlx::PgPool;
use support::fresh_database;
use time::macros::datetime;
use uuid::Uuid;

/// A Monday just after the weekly send hour, so the slot is due.
const SEND_TIME: time::OffsetDateTime = datetime!(2026-12-21 09:05 UTC);

fn note() -> DigestNote {
    DigestNote {
        subject: "The queue series is done".to_owned(),
        intro: "Part 3 is out.".to_owned(),
    }
}

async fn weekly_digest_with_a_post(pool: &PgPool) {
    save_settings(
        pool,
        DigestSettings {
            enabled: true,
            cadence: DigestCadence::Weekly,
        },
        None,
    )
    .await
    .expect("settings");
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at)
         values ($1, 'queues', 'post', 'Queues', 'body', '<p>body</p>', 'published', $2)",
    )
    .bind(Uuid::now_v7())
    .bind(datetime!(2026-12-17 10:00 UTC))
    .execute(pool)
    .await
    .expect("post");
}

async fn subscribe(pool: &PgPool, email: &str) {
    sqlx::query(
        "insert into subscribers (id, email, status, token, all_posts, digest)
         values ($1, $2, 'confirmed', $3, true, true)",
    )
    .bind(Uuid::now_v7())
    .bind(email)
    .bind(Uuid::now_v7().to_string())
    .execute(pool)
    .await
    .expect("subscriber");
}

async fn queued_digests(pool: &PgPool) -> Vec<serde_json::Value> {
    sqlx::query_scalar("select payload from outbox where event_type = 'newsletter.digest'")
        .fetch_all(pool)
        .await
        .expect("outbox")
}

#[tokio::test]
async fn a_saved_note_waits_for_the_next_digest_and_new_text_is_unsent_again() {
    let pool = fresh_database().await;
    assert!(pending_note(&pool).await.unwrap().is_none());

    save_note(&pool, &note()).await.unwrap();
    assert_eq!(pending_note(&pool).await.unwrap(), Some(note()));

    sqlx::query("update digest_note set sent_at = now()")
        .execute(&pool)
        .await
        .unwrap();
    assert!(pending_note(&pool).await.unwrap().is_none());

    save_note(&pool, &note()).await.unwrap();
    assert!(load_note(&pool).await.unwrap().sent_at.is_none());
}

#[tokio::test]
async fn the_digest_that_goes_out_carries_the_note_once() {
    let pool = fresh_database().await;
    weekly_digest_with_a_post(&pool).await;
    subscribe(&pool, "reader@example.com").await;
    save_note(&pool, &note()).await.unwrap();

    send_due(&pool, SEND_TIME).await.unwrap();

    let queued = queued_digests(&pool).await;
    assert_eq!(queued.len(), 1);
    assert_eq!(
        queued[0]["digest"]["note"]["subject"],
        "The queue series is done"
    );
    assert!(load_note(&pool).await.unwrap().sent_at.is_some());
    assert!(pending_note(&pool).await.unwrap().is_none());
}

#[tokio::test]
async fn a_digest_nobody_receives_keeps_the_note_for_the_next_one() {
    let pool = fresh_database().await;
    weekly_digest_with_a_post(&pool).await;
    save_note(&pool, &note()).await.unwrap();

    send_due(&pool, SEND_TIME).await.unwrap();

    assert!(queued_digests(&pool).await.is_empty());
    assert_eq!(pending_note(&pool).await.unwrap(), Some(note()));
}
