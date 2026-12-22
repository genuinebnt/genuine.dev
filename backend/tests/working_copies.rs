//! A live post's working copy (docs/AGENT-PLAN.md §39) on a real Postgres: the copy is the owner's pending text and nothing a
//! reader or a search can reach, it keeps the live version it started from while it is open, and closing it keeps the text.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like the other integration tests.

mod support;

use genuine_dev::app::ports::ContentRepository;
use genuine_dev::infra::repo::PgContentRepository;
use genuine_dev::infra::working_copies::{self, Closed, CopyFields};
use serde_json::json;
use sqlx::PgPool;
use support::fresh_database;

async fn live_post(pool: &PgPool) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, search_text, status, published_at)
         values (gen_random_uuid(), 'wal', 'post', 'WAL', 'The log is written first.', '<p>x</p>',
                 'The log is written first.', 'published', now())",
    )
    .execute(pool)
    .await
    .expect("live post");
}

fn fields(body: &str) -> CopyFields {
    CopyFields {
        title: "WAL, revised".to_owned(),
        summary: String::new(),
        body_markdown: body.to_owned(),
        cover_image: None,
        metadata: json!({}),
    }
}

#[tokio::test]
async fn pending_text_is_kept_apart_from_what_readers_and_search_see() {
    let pool = fresh_database().await;
    live_post(&pool).await;

    working_copies::save_copy(
        &pool,
        "wal",
        "1",
        &fields("A pending sentence, zanzibarquartz."),
        "owner",
        None,
    )
    .await
    .expect("saved")
    .expect("the post exists");

    let live: String = sqlx::query_scalar("select body_markdown from documents where slug = 'wal'")
        .fetch_one(&pool)
        .await
        .expect("live body");
    let found = PgContentRepository::new(pool.clone())
        .search_published("zanzibarquartz")
        .await
        .expect("search");
    assert_eq!(live, "The log is written first.");
    assert!(found.is_empty());
}

#[tokio::test]
async fn an_open_copy_keeps_the_version_it_started_from_while_its_text_changes() {
    let pool = fresh_database().await;
    live_post(&pool).await;
    working_copies::save_copy(&pool, "wal", "100", &fields("one"), "owner", None)
        .await
        .expect("saved");

    // The live post moved on to version 200 before the next autosave.
    let again = working_copies::save_copy(&pool, "wal", "200", &fields("two"), "owner", None)
        .await
        .expect("saved")
        .expect("exists");

    assert_eq!(again.base_version, "100");
    assert_eq!(again.body_markdown, "two");
}

#[tokio::test]
async fn a_discarded_copy_is_not_offered_but_its_text_stays_and_a_new_edit_starts_afresh() {
    let pool = fresh_database().await;
    live_post(&pool).await;
    working_copies::save_copy(&pool, "wal", "100", &fields("one"), "owner", None)
        .await
        .expect("saved");

    assert!(
        working_copies::close_copy(&pool, "wal", Closed::Discarded)
            .await
            .expect("closed")
    );
    assert!(
        working_copies::open_copy(&pool, "wal")
            .await
            .expect("read")
            .is_none()
    );
    let kept: String = sqlx::query_scalar("select body_markdown from document_working_copies")
        .fetch_one(&pool)
        .await
        .expect("the row stays");
    assert_eq!(kept, "one");
    assert!(
        !working_copies::close_copy(&pool, "wal", Closed::Discarded)
            .await
            .expect("nothing open")
    );

    let fresh = working_copies::save_copy(&pool, "wal", "200", &fields("three"), "owner", None)
        .await
        .expect("saved")
        .expect("exists");
    assert_eq!(
        fresh.base_version, "200",
        "a closed copy starts again from the live version"
    );
}

#[tokio::test]
async fn a_copy_of_a_post_that_does_not_exist_is_not_made() {
    let pool = fresh_database().await;

    let made = working_copies::save_copy(&pool, "nope", "1", &fields("x"), "owner", None)
        .await
        .expect("no error");

    assert!(made.is_none());
}
