//! What a save sends to the embedding provider, against a real Postgres: nothing while the page is still being written, and
//! then only the parts whose words changed. Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use std::sync::Mutex;
use std::time::Duration;

use genuine_dev::app::ports::{AiUsage, Embedded, EmbeddingProvider};
use genuine_dev::domain::Document;
use genuine_dev::error::AppError;
use genuine_dev::infra::ai::pipeline::{ReindexOutcome, Stored, Target, embed_pages};
use genuine_dev::infra::ai::saved_pages::{SETTLED, due};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

const MODEL: &str = "test-model";
const MINUTE: Duration = Duration::from_secs(60);

/// Gives every text the same vector and keeps what it was sent.
#[derive(Default)]
struct Listening(Mutex<Vec<String>>);

impl Listening {
    fn heard(&self) -> Vec<String> {
        std::mem::take(&mut self.0.lock().expect("not poisoned"))
    }
}

impl EmbeddingProvider for Listening {
    async fn embed(&self, texts: Vec<String>) -> Result<Embedded, AppError> {
        let mut vector = vec![0.0; 1024];
        vector[0] = 1.0;
        let vectors = vec![vector; texts.len()];
        self.0.lock().expect("not poisoned").extend(texts);
        Ok(Embedded {
            vectors,
            usage: AiUsage::default(),
        })
    }
}

/// A provider whose day is spent.
#[derive(Default)]
struct SpentDay(Mutex<usize>);

impl EmbeddingProvider for SpentDay {
    async fn embed(&self, _texts: Vec<String>) -> Result<Embedded, AppError> {
        *self.0.lock().expect("not poisoned") += 1;
        Err(AppError::Ai(
            "status 429: \"quotaId\": \"EmbedContentRequestsPerDay\"".to_owned(),
        ))
    }
}

async fn save(pool: &PgPool, slug: &str, body: &str, ago: Duration) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, updated_at) \
         values ($1, $2, 'post', $2, $3, '', 'draft', now() - make_interval(secs => $4)) \
         on conflict (slug) do update set body_markdown = excluded.body_markdown, updated_at = excluded.updated_at",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(body)
    .bind(ago.as_secs_f64())
    .execute(pool)
    .await
    .expect("saved");
}

async fn index<P: EmbeddingProvider>(
    target: &Target<'_, P>,
    documents: &[Document],
) -> ReindexOutcome {
    embed_pages(target, documents, Stored::Reuse, |_| true).await
}

async fn index_what_is_due(pool: &PgPool, provider: &Listening) -> usize {
    let documents = due(pool, MODEL, SETTLED).await.expect("due");
    let outcome = index(&target(pool, provider), &documents).await;
    assert_eq!(outcome.problem, None);
    outcome.done
}

fn target<'a, P>(pool: &'a PgPool, provider: &'a P) -> Target<'a, P> {
    Target {
        pool,
        provider,
        model: MODEL,
        batch_size: 20,
    }
}

const LOG: &str = "## The log\nEach change is written here first.\n";
const PAGES: &str = "## The pages\nThey follow later.\n";

#[tokio::test]
async fn a_draft_is_indexed_once_it_is_left_alone_and_then_only_where_its_words_changed() {
    let pool = fresh_database().await;
    let provider = Listening::default();

    save(&pool, "wal", &format!("{LOG}{PAGES}"), Duration::ZERO).await;
    assert_eq!(index_what_is_due(&pool, &provider).await, 0);
    assert!(
        provider.heard().is_empty(),
        "it may be saved again in a moment"
    );

    save(&pool, "wal", &format!("{LOG}{PAGES}"), 5 * MINUTE).await;
    assert_eq!(index_what_is_due(&pool, &provider).await, 1);
    assert_eq!(provider.heard(), [LOG, PAGES]);
    assert_eq!(index_what_is_due(&pool, &provider).await, 0);

    let longer = "## The pages\nA checkpoint writes them.\n";
    save(&pool, "wal", &format!("{LOG}{longer}"), 3 * MINUTE).await;
    sqlx::query("update document_embeddings set created_at = now() - interval '4 minutes'")
        .execute(&pool)
        .await
        .expect("aged");
    assert_eq!(index_what_is_due(&pool, &provider).await, 1);
    assert_eq!(provider.heard(), [longer]);
    let stored: Vec<String> =
        sqlx::query_scalar("select chunk_text from document_embeddings order by chunk_index")
            .fetch_all(&pool)
            .await
            .expect("stored");
    assert_eq!(stored, [LOG, longer]);
}

#[tokio::test]
async fn a_page_saved_while_it_was_being_embedded_keeps_nothing_of_the_older_text() {
    let pool = fresh_database().await;
    let provider = Listening::default();
    save(&pool, "wal", LOG, 5 * MINUTE).await;
    let read_before = due(&pool, MODEL, SETTLED).await.expect("due");
    save(&pool, "wal", PAGES, 4 * MINUTE).await;

    index(&target(&pool, &provider), &read_before).await;

    let stored: i64 = sqlx::query_scalar("select count(*) from document_embeddings")
        .fetch_one(&pool)
        .await
        .expect("counted");
    assert_eq!(stored, 0);
    assert_eq!(index_what_is_due(&pool, &provider).await, 1);
}

#[tokio::test]
async fn a_spent_day_ends_the_run_at_its_first_refusal() {
    let pool = fresh_database().await;
    let provider = SpentDay::default();
    for page in 0..30 {
        let body = format!("## Page {page}\nIts own words.\n");
        save(&pool, &format!("page-{page}"), &body, 5 * MINUTE).await;
    }
    let documents = due(&pool, MODEL, SETTLED).await.expect("due");

    let outcome = index(&target(&pool, &provider), &documents).await;

    assert_eq!(*provider.0.lock().expect("not poisoned"), 1);
    assert_eq!((outcome.done, outcome.failed), (30, 30));
}
