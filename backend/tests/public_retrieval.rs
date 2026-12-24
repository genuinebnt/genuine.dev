//! A reader-facing search never returns text from a document that is not published (docs/AGENT-PLAN.md §9).
//!
//! One draft and one scheduled post carry a word no published post has; every retrieval a reader or the
//! public assistant can reach is asked for it, and for the vector nearest to their chunks, and must come back
//! without them. Uses `TEST_DATABASE_SERVER_URL` like the other integration tests.

mod support;

use sqlx::PgPool;
use uuid::Uuid;

use agent_ports::stores::PageScope;
use genuine_dev::app::ports::ContentRepository;
use genuine_dev::infra::embeddings_repo::{self, EmbeddingRow};
use genuine_dev::infra::repo::PgContentRepository;
use genuine_dev::infra::search;
use support::fresh_database;

const SECRET_WORD: &str = "zanzibarquartz";

fn unit_vector(axis: usize) -> Vec<f32> {
    let mut vector = vec![0.0; 1024];
    vector[axis] = 1.0;
    vector
}

async fn document(pool: &PgPool, slug: &str, status: &str, text: &str) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, search_text, status, published_at, scheduled_at)
         values ($1, $2, 'post', $3, $4, $5, $4, $6,
                 case when $6 = 'published' then now() end,
                 case when $6 = 'scheduled' then now() + interval '1 day' end)",
    )
    .bind(id)
    .bind(slug)
    .bind(format!("About {slug}"))
    .bind(text)
    .bind(format!("<p>{text}</p>"))
    .bind(status)
    .execute(pool)
    .await
    .expect("document");
    sqlx::query(
        "insert into document_code_blocks (document_id, position, language, code) values ($1, 0, 'rust', $2)",
    )
    .bind(id)
    .bind(format!("let {SECRET_WORD} = {};", slug.len()))
    .execute(pool)
    .await
    .expect("code block");
    embeddings_repo::replace_embeddings(
        pool,
        id,
        support::saved_at(pool, id).await,
        "current",
        vec![EmbeddingRow {
            chunk_text: text.to_owned(),
            embedding: unit_vector(0),
        }],
    )
    .await
    .expect("embedding");
    id
}

async fn site_with_unpublished_text() -> PgPool {
    let pool = fresh_database().await;
    document(&pool, "live-post", "published", "A post about queues.").await;
    document(
        &pool,
        "private-draft",
        "draft",
        &format!("Notes on {SECRET_WORD} not yet public."),
    )
    .await;
    document(
        &pool,
        "coming-soon",
        "scheduled",
        &format!("Next week: {SECRET_WORD}."),
    )
    .await;
    pool
}

#[tokio::test]
async fn full_text_search_never_matches_an_unpublished_document() {
    let pool = site_with_unpublished_text().await;

    let hits = search::full_text(&pool, SECRET_WORD).await.unwrap();
    let repo_hits = PgContentRepository::new(pool.clone())
        .search_published(SECRET_WORD)
        .await
        .unwrap();

    assert!(hits.is_empty());
    assert!(repo_hits.is_empty());
}

#[tokio::test]
async fn code_and_close_match_search_skip_unpublished_documents() {
    let pool = site_with_unpublished_text().await;

    let code = search::code(&pool, SECRET_WORD).await.unwrap();
    let close = search::close_matches(&pool, "zanzibarquarts")
        .await
        .unwrap();

    assert!(code.iter().all(|hit| hit.slug == "live-post"));
    assert!(close.is_empty());
}

#[tokio::test]
async fn listings_and_the_index_skip_unpublished_documents() {
    let pool = site_with_unpublished_text().await;

    let recent = PgContentRepository::new(pool.clone())
        .list_recent_published_posts(20)
        .await
        .unwrap();
    let index = search::index_entries(&pool).await.unwrap();
    let by_slug = search::by_slugs(&pool, &["private-draft", "coming-soon"])
        .await
        .unwrap();

    assert_eq!(recent.len(), 1);
    assert_eq!(index.len(), 1);
    assert!(by_slug.is_empty());
}

#[tokio::test]
async fn a_vector_search_for_readers_leaves_unpublished_chunks_out_of_the_candidates() {
    let pool = site_with_unpublished_text().await;

    // The query is identical to every chunk, so a draft would tie for first place if it were a candidate.
    let public = embeddings_repo::nearest_chunks(
        &pool,
        unit_vector(0),
        "current",
        1,
        PageScope::PublishedOnly,
    )
    .await
    .unwrap();
    let owners =
        embeddings_repo::nearest_chunks(&pool, unit_vector(0), "current", 10, PageScope::EveryPage)
            .await
            .unwrap();

    assert_eq!(public.len(), 1);
    assert_eq!(public[0].document_slug, "live-post");
    assert_eq!(owners.len(), 3);
}
