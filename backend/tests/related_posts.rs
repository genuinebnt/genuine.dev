//! Related posts by meaning (against a real Postgres with pgvector).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use sqlx::PgPool;
use uuid::Uuid;

use genuine_dev::infra::repo::get_vector_neighbours;
use support::fresh_database;

async fn published_post(pool: &PgPool, slug: &str, series: Option<Uuid>) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at, series_id, series_part)
         values ($1, $2, 'post', $2, 'body', '<p>body</p>', 'published', now(), $3, case when $3::uuid is null then null else 1 end)",
    )
    .bind(id)
    .bind(slug)
    .bind(series)
    .execute(pool)
    .await
    .expect("post");
    sqlx::query(
        "insert into document_embeddings (id, document_id, chunk_index, chunk_text, embedding, model)
         values (gen_random_uuid(), $1, 0, 'x', (select array_fill(0.1::real, array[1024]))::vector, 'test-model')",
    )
    .bind(id)
    .execute(pool)
    .await
    .expect("embedding");
    id
}

#[tokio::test]
async fn a_neighbour_in_a_series_is_listed_when_the_post_asked_about_is_in_none() {
    let (pool, _keep) = fresh_database().await;
    let series = Uuid::now_v7();
    sqlx::query("insert into series (id, slug, name) values ($1, 'locks', 'Locks')")
        .bind(series)
        .execute(&pool)
        .await
        .expect("series");
    published_post(&pool, "standalone", None).await;
    published_post(&pool, "in-a-series", Some(series)).await;

    let related = get_vector_neighbours(&pool, "standalone", 5)
        .await
        .expect("related posts");

    assert_eq!(related.len(), 1);
    assert_eq!(related[0].slug, "in-a-series");
}
