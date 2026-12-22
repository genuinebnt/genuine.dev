//! A change to a document's words made for many at once, against a real Postgres. Uses `TEST_DATABASE_SERVER_URL` like
//! the other database tests.

mod support;

use genuine_dev::app::document_use_cases::{SaveDocument, Words};
use genuine_dev::app::ports::{ContentRepository, RevisionRepository};
use genuine_dev::domain::{Document, Slug};
use genuine_dev::infra::document_index::PgDocumentIndexRepository;
use genuine_dev::infra::links::load_slug_index;
use genuine_dev::infra::repo::{PgContentRepository, PgRevisionRepository};
use render::MarkdownRenderer;
use sqlx::PgPool;
use support::fresh_database;
use uuid::Uuid;

async fn stored(pool: &PgPool) -> Document {
    PgContentRepository::new(pool.clone())
        .get_by_slug(&Slug::parse("part-two").expect("slug"))
        .await
        .expect("read")
        .expect("document")
}

#[tokio::test]
async fn a_revised_part_of_a_series_keeps_its_place_its_date_and_the_version_from_before() {
    let pool = fresh_database().await;
    // The series was renamed since: its address no longer follows from its name.
    let series = Uuid::now_v7();
    sqlx::query("insert into series (id, slug, name) values ($1, 'parsing', 'Crafting a parser')")
        .bind(series)
        .execute(&pool)
        .await
        .expect("series");
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at, metadata, series_id, series_part)
         values ($1, 'part-one', 'post', 'Part one', 'Start here.', '', 'published', now() - interval '9 days', '{}', $3, 1),
                ($2, 'part-two', 'post', 'Part two', 'A web socket.', '', 'published', now() - interval '3 days', '{\"topic\": \"web\"}', $3, 2)",
    )
    .bind(Uuid::now_v7())
    .bind(Uuid::now_v7())
    .bind(series)
    .execute(&pool)
    .await
    .expect("parts");

    let content = PgContentRepository::new(pool.clone());
    let revisions = PgRevisionRepository::new(pool.clone());
    let index = PgDocumentIndexRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(&pool).await.expect("targets");
    let before = stored(&pool).await;
    let words = Words {
        body_markdown: "A WebSocket.".to_owned(),
        ..Words::of(&before)
    };
    let kept = SaveDocument::new(&content, &renderer, &revisions, &index)
        .revise(before.clone(), words, &targets)
        .await
        .expect("revised");

    let after = stored(&pool).await;
    assert!(after.body_html.contains("A WebSocket."));
    assert_eq!(after.updated_at, kept.doc.updated_at);
    assert_eq!(after.lifecycle, before.lifecycle);
    let place = after.series.expect("still in its series");
    assert_eq!((place.slug.as_str(), place.part), ("parsing", 2));
    let was = revisions
        .get("part-two", kept.before)
        .await
        .expect("read")
        .expect("the version from before");
    assert_eq!(was.body_markdown, "A web socket.");
}
