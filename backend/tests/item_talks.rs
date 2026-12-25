//! What was said about an item of a post: kept with its document, as many as fit, the oldest let go first.

mod support;

use genuine_dev::infra::item_talks::{self, ItemTalk, MOST_TALKS};
use serde_json::json;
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

fn talk(said: &str) -> ItemTalk {
    ItemTalk {
        id: Uuid::new_v4(),
        talk: json!({ "turns": [{ "asked": said }] }),
    }
}

#[tokio::test]
async fn a_talk_is_kept_as_it_was_last_and_belongs_to_one_document() {
    let pool = fresh_database().await;
    draft(&pool, "queue").await;
    draft(&pool, "raft").await;
    let first = talk("shorter");
    assert!(
        item_talks::keep(&pool, "queue", &first)
            .await
            .expect("kept")
    );
    let later = ItemTalk {
        id: first.id,
        ..talk("keep the end")
    };
    assert!(
        item_talks::keep(&pool, "queue", &later)
            .await
            .expect("again")
    );

    assert!(
        !item_talks::keep(&pool, "raft", &first)
            .await
            .expect("not taken over")
    );
    assert!(
        !item_talks::remove(&pool, "raft", first.id)
            .await
            .expect("not removed")
    );
    assert!(
        !item_talks::keep(&pool, "gone", &talk("x"))
            .await
            .expect("no such post")
    );
    assert_eq!(
        item_talks::list(&pool, "queue").await.expect("list"),
        vec![later]
    );

    assert!(
        item_talks::remove(&pool, "queue", first.id)
            .await
            .expect("removed")
    );
    assert!(
        item_talks::list(&pool, "queue")
            .await
            .expect("list")
            .is_empty()
    );
}

#[tokio::test]
async fn the_talk_touched_longest_ago_goes_when_a_post_has_too_many() {
    let pool = fresh_database().await;
    draft(&pool, "queue").await;
    let oldest = talk("first");
    let touched = talk("second");
    for one in [&oldest, &touched] {
        assert!(item_talks::keep(&pool, "queue", one).await.expect("kept"));
    }
    for n in 2..MOST_TALKS {
        assert!(
            item_talks::keep(&pool, "queue", &talk(&n.to_string()))
                .await
                .expect("kept")
        );
    }
    assert!(
        item_talks::keep(&pool, "queue", &touched)
            .await
            .expect("touched")
    );
    assert!(
        item_talks::keep(&pool, "queue", &talk("one more"))
            .await
            .expect("kept")
    );

    let ids: Vec<Uuid> = item_talks::list(&pool, "queue")
        .await
        .expect("list")
        .iter()
        .map(|kept| kept.id)
        .collect();
    assert_eq!(ids.len() as i64, MOST_TALKS);
    assert!(ids.contains(&touched.id) && !ids.contains(&oldest.id));
}
