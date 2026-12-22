//! What the owner cut from a draft: kept beside the document, off the list when it is back, and never lost.

mod support;

use genuine_dev::infra::cuttings::{self, NewCutting};
use sqlx::PgPool;
use support::fresh_database;
use uuid::Uuid;

async fn draft(pool: &PgPool, slug: &str) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, search_text, status)
         values (gen_random_uuid(), $1, 'post', $1, 'x', '<p>x</p>', 'x', 'draft')",
    )
    .bind(slug)
    .execute(pool)
    .await
    .expect("draft");
}

fn cutting(text: &str) -> NewCutting {
    NewCutting {
        id: Uuid::new_v4(),
        body_markdown: text.to_owned(),
        section: "The queue".to_owned(),
        after_text: "The trick is a dummy node.".to_owned(),
        origin: None,
    }
}

#[tokio::test]
async fn a_cutting_put_back_leaves_the_list_and_an_undo_brings_the_same_one_again() {
    let pool = fresh_database().await;
    draft(&pool, "queue").await;
    let cut = cutting("A spin lock was faster until the machine had more threads than cores.");
    assert!(cuttings::keep(&pool, "queue", &cut).await.expect("kept"));
    let first = cuttings::list(&pool, "queue").await.expect("list");

    assert!(cuttings::remove(&pool, "queue", cut.id).await.expect("off"));
    assert!(
        cuttings::list(&pool, "queue")
            .await
            .expect("list")
            .is_empty()
    );
    assert!(
        !cuttings::remove(&pool, "queue", cut.id)
            .await
            .expect("already off")
    );

    assert!(cuttings::keep(&pool, "queue", &cut).await.expect("again"));
    assert_eq!(cuttings::list(&pool, "queue").await.expect("list"), first);
}

#[tokio::test]
async fn a_cutting_belongs_to_one_document() {
    let pool = fresh_database().await;
    draft(&pool, "queue").await;
    draft(&pool, "raft").await;
    let cut = cutting("Some history: the paper is from 1996.");
    assert!(cuttings::keep(&pool, "queue", &cut).await.expect("kept"));

    assert!(
        !cuttings::keep(&pool, "raft", &cut)
            .await
            .expect("not taken over")
    );
    assert!(
        !cuttings::remove(&pool, "raft", cut.id)
            .await
            .expect("not removed")
    );
    assert!(
        cuttings::list(&pool, "raft")
            .await
            .expect("list")
            .is_empty()
    );
    assert_eq!(cuttings::list(&pool, "queue").await.expect("list").len(), 1);
    assert!(
        !cuttings::keep(&pool, "gone", &cutting("text"))
            .await
            .expect("no such post")
    );
}
