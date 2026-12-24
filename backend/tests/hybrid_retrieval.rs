//! Hybrid search over pages for the assistant (docs/AGENT-PLAN.md §9): who may see what, both rankings together, and the
//! words answering alone when meaning is off or fails.
//!
//! The embedding model here is a stand-in that gives a text one axis per topic word it holds. It shows that the parts are
//! wired and fused; it says nothing about how good a real model's meanings are.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like the other integration tests.

mod support;

use std::sync::atomic::{AtomicUsize, Ordering};

use agent_core::{CallId, RunId};
use agent_ports::stores::{PageIndex, PageScope};
use agent_ports::{BoxFuture, BudgetLeft, Progress, Tool, ToolContext};
use agent_testkit::conformance::{PageShelf, WrittenPage, page_index_conformance};
use render::{MarkdownRenderer, NoLinkTargets, Renderer};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use genuine_dev::app::ports::{Embedded, EmbeddingProvider};
use genuine_dev::error::AppError;
use genuine_dev::infra::agent::passages_pack;
use genuine_dev::infra::agent::stores::Stores;
use genuine_dev::infra::ai::chunking::chunk_markdown;
use genuine_dev::infra::embeddings_repo::{self, EmbeddingRow};
use genuine_dev::infra::page_index::PgPageIndex;
use genuine_dev::infra::retrieval::{self, Found, Meaning, QueryEmbedder};
use genuine_dev::infra::search_text::reader_text;
use support::fresh_database;

const MODEL: &str = "stand-in";
const SECRET_WORD: &str = "zanzibarquartz";

/// Words the stand-in treats as meaning the same thing, one axis per group.
const TOPICS: [&[&str]; 3] = [
    &["queue", "queues", "backlog"],
    &["retry", "retries", "backoff"],
    &["compiler", "register", "registers"],
];

fn stand_in_vector(text: &str) -> Vec<f32> {
    let text = text.to_lowercase();
    let mut vector = vec![0.0; 1024];
    for (axis, words) in TOPICS.iter().enumerate() {
        vector[axis] = words.iter().map(|w| text.matches(w).count()).sum::<usize>() as f32;
    }
    // Never all zeros, which has no cosine distance to anything.
    vector[1023] = 0.1;
    vector
}

#[derive(Default)]
struct StandIn {
    calls: AtomicUsize,
}

impl EmbeddingProvider for StandIn {
    async fn embed(&self, texts: Vec<String>) -> Result<Embedded, AppError> {
        self.calls.fetch_add(1, Ordering::Relaxed);
        Ok(Embedded {
            vectors: texts.iter().map(|text| stand_in_vector(text)).collect(),
            usage: Default::default(),
        })
    }
}

struct Broken;

impl EmbeddingProvider for Broken {
    async fn embed(&self, _texts: Vec<String>) -> Result<Embedded, AppError> {
        Err(AppError::Ai("429 Too Many Requests".into()))
    }
}

struct Silent;

impl EmbeddingProvider for Silent {
    async fn embed(&self, _texts: Vec<String>) -> Result<Embedded, AppError> {
        std::future::pending().await
    }
}

fn embedder<E>(provider: E) -> QueryEmbedder<E> {
    QueryEmbedder {
        provider,
        model: MODEL.to_owned(),
    }
}

/// Saves a page as the site does (rendered body, reader text) and embeds its chunks with the stand-in.
async fn page(pool: &PgPool, slug: &str, status: &str, markdown: &str) -> Uuid {
    let id = saved(pool, slug, status, markdown).await;
    embed(pool, id, markdown).await;
    id
}

async fn saved(pool: &PgPool, slug: &str, status: &str, markdown: &str) -> Uuid {
    let id = Uuid::now_v7();
    let html = MarkdownRenderer::new()
        .render(markdown, &NoLinkTargets)
        .html;
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, search_text, status, published_at, scheduled_at)
         values ($1, $2, 'post', $3, $4, $5, $6, $7,
                 case when $7 = 'published' then now() end,
                 case when $7 = 'scheduled' then now() + interval '1 day' end)",
    )
    .bind(id)
    .bind(slug)
    .bind(format!("About {slug}"))
    .bind(markdown)
    .bind(&html)
    .bind(reader_text(&html))
    .bind(status)
    .execute(pool)
    .await
    .expect("page");
    id
}

async fn embed(pool: &PgPool, id: Uuid, markdown: &str) {
    let rows = chunk_markdown(markdown)
        .into_iter()
        .map(|chunk_text| EmbeddingRow {
            embedding: stand_in_vector(&chunk_text),
            chunk_text,
        })
        .collect();
    let version = support::saved_at(pool, id).await;
    embeddings_repo::replace_embeddings(pool, id, version, MODEL, rows)
        .await
        .expect("embeddings");
}

fn slugs(found: &Found) -> Vec<&str> {
    found.passages.iter().map(|p| p.slug.as_str()).collect()
}

async fn search(pool: &PgPool, question: &str, scope: PageScope) -> Found {
    retrieval::passages(
        &PgPageIndex::new(pool.clone()),
        question,
        scope,
        5,
        Some(&embedder(StandIn::default())),
    )
    .await
    .expect("search")
}

async fn site_with_private_pages() -> PgPool {
    let pool = fresh_database().await;
    page(
        &pool,
        "live-queues",
        "published",
        "Queues in general.\n\n## Retries\n\nA retry waits longer each time.\n\n## Naming\n\nNames matter.\n",
    )
    .await;
    page(
        &pool,
        "private-draft",
        "draft",
        &format!("## Secret\n\nThe {SECRET_WORD} queue retry plan.\n"),
    )
    .await;
    page(
        &pool,
        "coming-soon",
        "scheduled",
        &format!("Next week: {SECRET_WORD} queues and retries."),
    )
    .await;
    pool
}

#[tokio::test]
async fn a_reader_search_never_returns_a_draft_or_a_scheduled_page_by_words_or_meaning() {
    let pool = site_with_private_pages().await;

    let by_both = search(&pool, "queue retry", PageScope::PublishedOnly).await;
    let by_secret = search(&pool, SECRET_WORD, PageScope::PublishedOnly).await;
    let by_typo = search(&pool, "zanzibarquarts", PageScope::PublishedOnly).await;

    assert_eq!(by_both.meaning, Meaning::Used);
    assert_eq!(slugs(&by_both), ["live-queues"]);
    for found in [by_both, by_secret, by_typo] {
        assert!(
            found
                .passages
                .iter()
                .all(|p| p.status == "published" && !p.text.contains(SECRET_WORD)),
            "{:?}",
            found.passages
        );
    }
}

#[tokio::test]
async fn an_owner_search_finds_drafts_and_says_they_are_not_published() {
    let pool = site_with_private_pages().await;

    let found = search(&pool, SECRET_WORD, PageScope::EveryPage).await;

    let draft = found
        .passages
        .iter()
        .find(|p| p.slug == "private-draft")
        .expect("the draft");
    assert_eq!(draft.status, "draft");
    assert_eq!(draft.url, "/admin/edit/private-draft");
}

#[tokio::test]
async fn a_passage_is_the_part_that_answers_with_a_link_to_its_heading() {
    let pool = site_with_private_pages().await;

    let found = search(
        &pool,
        "how long does a retry wait",
        PageScope::PublishedOnly,
    )
    .await;

    let best = &found.passages[0];
    assert_eq!(best.section.as_deref(), Some("Retries"));
    assert_eq!(best.url, "/writing/live-queues#retries");
    assert_eq!(best.text, "A retry waits longer each time.");
}

#[tokio::test]
async fn meaning_finds_a_page_that_shares_no_word_with_the_question_and_both_rankings_count() {
    let pool = fresh_database().await;
    page(&pool, "words-only", "published", "Office chairs and desks.").await;
    page(&pool, "meaning-only", "published", "Exponential backoff.").await;
    page(
        &pool,
        "both",
        "published",
        "Retry your chairs, then back off: backoff.",
    )
    .await;

    let found = search(&pool, "retries chairs", PageScope::PublishedOnly).await;

    assert_eq!(found.passages[0].slug, "both");
    assert!(
        slugs(&found).contains(&"meaning-only"),
        "{:?}",
        slugs(&found)
    );
    assert!(slugs(&found).contains(&"words-only"), "{:?}", slugs(&found));
}

#[tokio::test]
async fn the_words_answer_alone_when_meaning_is_off_fails_or_never_answers() {
    let pool = site_with_private_pages().await;

    let off = retrieval::passages::<StandIn>(
        &PgPageIndex::new(pool.clone()),
        "retry",
        PageScope::PublishedOnly,
        5,
        None,
    )
    .await
    .expect("off");
    let failed = retrieval::passages(
        &PgPageIndex::new(pool.clone()),
        "retry",
        PageScope::PublishedOnly,
        5,
        Some(&embedder(Broken)),
    )
    .await
    .expect("failed");
    let silent = retrieval::passages(
        &PgPageIndex::new(pool.clone()),
        "retry",
        PageScope::PublishedOnly,
        5,
        Some(&embedder(Silent)),
    )
    .await
    .expect("silent");

    assert_eq!(off.meaning, Meaning::Off);
    assert_eq!(failed.meaning, Meaning::Failed);
    assert_eq!(silent.meaning, Meaning::Failed);
    for found in [off, failed, silent] {
        assert_eq!(slugs(&found), ["live-queues"]);
    }
}

#[tokio::test]
async fn text_left_in_the_embeddings_from_a_draft_is_never_shown_to_a_reader() {
    let pool = fresh_database().await;
    let id = page(
        &pool,
        "published-since",
        "draft",
        &format!("## Queues\n\nThe {SECRET_WORD} client queue."),
    )
    .await;
    // Published with the private line removed, and the re-embedding never ran.
    let clean = "## Queues\n\nA client queue.";
    let html = MarkdownRenderer::new().render(clean, &NoLinkTargets).html;
    sqlx::query(
        "update documents set status = 'published', published_at = now(), body_markdown = $2, body_html = $3,
                search_text = $4 where id = $1",
    )
    .bind(id)
    .bind(clean)
    .bind(&html)
    .bind(reader_text(&html))
    .execute(&pool)
    .await
    .expect("publish");

    let chunks = embeddings_repo::nearest_chunks(
        &pool,
        stand_in_vector("queue"),
        MODEL,
        10,
        PageScope::PublishedOnly,
    )
    .await
    .expect("chunks");
    let found = search(&pool, "queue", PageScope::PublishedOnly).await;

    assert!(
        chunks.is_empty(),
        "the stale chunk is what reader search quotes"
    );
    assert_eq!(found.passages[0].text, "A client queue.");
}

#[tokio::test]
async fn a_current_chunk_is_still_found_after_the_published_check() {
    let pool = fresh_database().await;
    page(
        &pool,
        "long",
        "published",
        &format!("## One\n\n{}\n\n## Two\n\nA queue.\n", "word ".repeat(900)),
    )
    .await;

    let chunks = embeddings_repo::nearest_chunks(
        &pool,
        stand_in_vector("queue"),
        MODEL,
        10,
        PageScope::PublishedOnly,
    )
    .await
    .expect("chunks");

    assert!(
        chunks.len() > 2,
        "every current chunk passes: {}",
        chunks.len()
    );
}

fn context() -> ToolContext {
    ToolContext {
        run: RunId(Uuid::now_v7()),
        call: CallId::new("call").expect("call"),
        idempotency_key: "key".to_owned(),
        cancel: Default::default(),
        progress: Progress::silent(),
        budget: BudgetLeft::unlimited(),
    }
}

fn only(
    tools: Result<Vec<std::sync::Arc<dyn Tool>>, agent_core::IdError>,
) -> std::sync::Arc<dyn Tool> {
    tools.expect("tools").remove(0)
}

async fn call(tool: &dyn Tool, args: Value) -> Result<Value, String> {
    tool.call(context(), args)
        .await
        .map(|output| output.content)
        .map_err(|error| error.message)
}

#[tokio::test]
async fn the_visitors_tool_cannot_be_argued_into_reading_drafts() {
    let pool = site_with_private_pages().await;
    let pages = Stores::postgres(&pool).pages;
    let public = only(passages_pack::public_tools(&pool, &pages));
    let owners = only(passages_pack::owner_tools(&pool, &pages));

    let asked = call(&*public, json!({ "query": SECRET_WORD, "limit": 8 }))
        .await
        .expect("answered");
    let widened = call(&*public, json!({ "query": SECRET_WORD, "scope": "all" })).await;
    let owned = call(&*owners, json!({ "query": SECRET_WORD }))
        .await
        .expect("answered");

    assert_eq!(asked["passages"], json!([]));
    assert!(widened.is_err(), "an argument it does not know is refused");
    assert_eq!(
        asked["matched_by"], "words only",
        "no embedding key is set here"
    );
    assert!(owned["passages"].to_string().contains("private-draft"));
}

/// The site's own index, written to as a save and its re-embedding do.
struct Site {
    pool: PgPool,
    index: PgPageIndex,
}

impl PageShelf for Site {
    fn index(&self) -> &dyn PageIndex {
        &self.index
    }

    fn write<'a>(&'a self, page: WrittenPage<'a>) -> BoxFuture<'a, ()> {
        Box::pin(async move {
            let status = if page.published { "published" } else { "draft" };
            let id = saved(&self.pool, page.name, status, &page.piece()).await;
            let version = support::saved_at(&self.pool, id).await;
            let row = EmbeddingRow {
                chunk_text: page.piece(),
                embedding: page.meaning,
            };
            embeddings_repo::replace_embeddings(&self.pool, id, version, page.model, vec![row])
                .await
                .expect("embeddings");
        })
    }
}

#[tokio::test]
async fn the_site_index_passes_the_conformance_suite() {
    let pool = fresh_database().await;
    let site = Site {
        index: PgPageIndex::new(pool.clone()),
        pool,
    };

    page_index_conformance(&site, 1024).await;
}
