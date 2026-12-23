//! The kept ⌘K index (`infra::search_index`) against a real Postgres: made once while nothing changes, and never behind
//! the published pages, whichever way they were changed.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use std::sync::Arc;

use genuine_dev::infra::search_index::KeptSearchIndex;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn add(pool: &PgPool, slug: &str, status: &str) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at) \
         values ($1, $2, 'post', $2, '', '<h2 id=\"why\">Why it works</h2>', $3, now())",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(status)
    .execute(pool)
    .await
    .expect("added");
}

async fn run(pool: &PgPool, statement: &'static str) {
    sqlx::query(statement).execute(pool).await.expect("ran");
}

#[tokio::test]
async fn is_made_once_while_no_published_page_changes() {
    let pool = fresh_database().await;
    add(&pool, "raft", "published").await;
    let kept = KeptSearchIndex::default();

    let first = kept.documents(&pool).await.unwrap();
    add(&pool, "unfinished", "draft").await;
    let second = kept.documents(&pool).await.unwrap();

    assert!(Arc::ptr_eq(&first, &second));
    assert_eq!(first[0].headings, ["Why it works"]);
}

#[tokio::test]
async fn follows_every_change_to_a_published_page_even_one_that_keeps_its_date() {
    let pool = fresh_database().await;
    let kept = KeptSearchIndex::default();
    assert!(kept.documents(&pool).await.unwrap().is_empty());

    add(&pool, "raft", "published").await;
    add(&pool, "paxos", "draft").await;
    let slugs = async || -> Vec<String> {
        let documents = kept.documents(&pool).await.unwrap();
        let mut slugs: Vec<_> = documents.iter().map(|d| d.slug.clone()).collect();
        slugs.sort();
        slugs
    };
    assert_eq!(slugs().await, ["raft"]);

    run(
        &pool,
        "update documents set status = 'published' where slug = 'paxos'",
    )
    .await;
    assert_eq!(slugs().await, ["paxos", "raft"]);

    run(
        &pool,
        "update documents set slug = 'raft-explained' where slug = 'raft'",
    )
    .await;
    assert_eq!(slugs().await, ["paxos", "raft-explained"]);

    run(&pool, "delete from documents where slug = 'paxos'").await;
    assert_eq!(slugs().await, ["raft-explained"]);

    run(
        &pool,
        "update documents set metadata = '{\"tags\": [\"consensus\"]}'",
    )
    .await;
    assert_eq!(kept.documents(&pool).await.unwrap()[0].tags, ["consensus"]);

    run(
        &pool,
        "insert into series (slug, name) values ('agreement', 'Agreement')",
    )
    .await;
    run(
        &pool,
        "update documents set series_id = (select id from series), series_part = 1",
    )
    .await;
    run(&pool, "update series set name = 'Reaching agreement'").await;
    assert_eq!(
        kept.documents(&pool).await.unwrap()[0].series.as_deref(),
        Some("Reaching agreement")
    );
}
