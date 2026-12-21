//! Edits staged for a live post (migration 0105) on a real Postgres: they are kept per post, staging the same edit twice
//! leaves one, and the editor can drop one by its id.

mod support;

use genuine_dev::infra::agent::staged;
use support::fresh_database;

#[tokio::test]
async fn an_edit_is_staged_once_per_post_and_dropped_by_its_id() {
    let pool = fresh_database().await;

    let first = staged::add(&pool, "wal", "the page", "the data page", None)
        .await
        .expect("staged");
    let again = staged::add(&pool, "wal", "the page", "the data page", None)
        .await
        .expect("staged again");
    staged::add(&pool, "raft", "a", "b", None)
        .await
        .expect("another post");

    assert_eq!(first.id, again.id, "the same edit is one card");
    assert_eq!(staged::list(&pool, "wal").await.expect("list").len(), 1);

    assert!(
        !staged::remove(&pool, "raft", first.id)
            .await
            .expect("remove"),
        "an id of another post removes nothing"
    );
    assert!(
        staged::remove(&pool, "wal", first.id)
            .await
            .expect("remove")
    );
    assert!(staged::list(&pool, "wal").await.expect("list").is_empty());
    assert_eq!(staged::list(&pool, "raft").await.expect("list").len(), 1);
}

#[tokio::test]
async fn an_edit_staged_long_ago_is_no_longer_offered() {
    let pool = fresh_database().await;
    let old = staged::add(&pool, "wal", "x", "y", None)
        .await
        .expect("staged");
    sqlx::query(
        "update agent_staged_edits set created_at = now() - interval '15 days' where id = $1",
    )
    .bind(old.id)
    .execute(&pool)
    .await
    .expect("age it");

    assert!(staged::list(&pool, "wal").await.expect("list").is_empty());
}
