//! Glossary terms suggested from published pages against a real Postgres: a page is read once and again only when its
//! words change, a suggestion waits in the inbox and is defined only when accepted, and nothing is asked twice.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use std::sync::atomic::{AtomicUsize, Ordering};

use agent_ports::BoxFuture;
use agent_ports::stores::{ProposalId, ProposalState};
use genuine_dev::app::ports::{AiRequest, AiUsage, ModelAnswer, TextModel};
use genuine_dev::error::AppError;
use genuine_dev::infra::agent::admin_pack::{AdminDispatch, WriteVerb};
use genuine_dev::infra::agent::glossary_harvest::{Scan, scan_next};
use genuine_dev::infra::agent::inbox_settings::{self, InboxSettings};
use genuine_dev::infra::agent::stores::Stores;
use genuine_dev::infra::agent::{inbox, journal, proposals};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

const SENTENCE: &str = "A write-ahead log records each change before the page is written.";

/// A model that always gives the same answer and counts how often it was asked.
struct Scripted {
    answer: String,
    asked: AtomicUsize,
}

impl Scripted {
    fn naming(term: &str) -> Self {
        Self {
            answer: json!({ "terms": [{ "term": term, "definition": "Changes are written here first.", "quote": SENTENCE }] })
                .to_string(),
            asked: AtomicUsize::new(0),
        }
    }

    fn times(&self) -> usize {
        self.asked.load(Ordering::SeqCst)
    }
}

impl TextModel for Scripted {
    async fn complete(&self, _request: AiRequest) -> Result<ModelAnswer, AppError> {
        self.asked.fetch_add(1, Ordering::SeqCst);
        Ok(ModelAnswer {
            text: self.answer.clone(),
            usage: AiUsage::default(),
        })
    }
}

/// The glossary routes as the assistant sees them, kept in the real table with the journal row beside each change.
struct Desk(PgPool);

impl AdminDispatch for Desk {
    fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            let rows: Vec<(Uuid, String, String)> =
                sqlx::query_as("select id, term, definition from glossary_terms")
                    .fetch_all(&self.0)
                    .await
                    .map_err(|error| error.to_string())?;
            let terms: Vec<Value> = rows
                .into_iter()
                .map(|(id, term, definition)| json!({ "id": id, "term": term, "definition": definition }))
                .collect();
            Ok((200, Value::Array(terms)))
        })
    }

    fn write(
        &self,
        _verb: WriteVerb,
        _uri: String,
        body: Option<Value>,
        run: String,
    ) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            let body = body.ok_or("no body")?;
            sqlx::query("insert into glossary_terms (id, term, definition) values ($1, $2, $3)")
                .bind(
                    body["id"]
                        .as_str()
                        .and_then(|id| Uuid::parse_str(id).ok())
                        .ok_or("no id")?,
                )
                .bind(body["term"].as_str())
                .bind(body["definition"].as_str())
                .execute(&self.0)
                .await
                .map_err(|error| error.to_string())?;
            let made = &body["journal"]["made"];
            journal::record(
                &self.0,
                run.parse().map_err(|_| "the run is not a uuid")?,
                made["tool"].as_str().unwrap_or_default(),
                ("term", made["target_id"].as_str().unwrap_or_default()),
                &made["before"],
                &made["after"],
            )
            .await
            .map_err(|error| error.to_string())?;
            Ok((201, json!({})))
        })
    }
}

async fn publish(pool: &PgPool, slug: &str, paragraph: &str) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at, updated_at) \
         values ($1, $2, 'post', 'Durability', $3, $4, 'published', now(), now() - interval '1 hour')",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(paragraph)
    .bind(format!("<p>{paragraph}</p>"))
    .execute(pool)
    .await
    .expect("published");
}

async fn save_again(pool: &PgPool, slug: &str, paragraph: &str) {
    sqlx::query(
        "update documents set body_html = $2, updated_at = now() - interval '3 minutes' where slug = $1",
    )
    .bind(slug)
    .bind(format!("<p>{paragraph}</p>"))
    .execute(pool)
    .await
    .expect("saved");
}

#[tokio::test]
async fn a_page_is_read_once_and_again_only_when_its_words_change() {
    let pool = fresh_database().await;
    publish(&pool, "durability", SENTENCE).await;
    let model = Scripted::naming("write-ahead log");

    let first = scan_next(&pool, &Stores::postgres(&pool), &model)
        .await
        .expect("scanned");
    assert_eq!(first, Scan::Read { suggested: 1 });
    assert_eq!(
        scan_next(&pool, &Stores::postgres(&pool), &model)
            .await
            .expect("scanned"),
        Scan::Idle
    );

    save_again(&pool, "durability", SENTENCE).await;
    assert_eq!(
        scan_next(&pool, &Stores::postgres(&pool), &model)
            .await
            .expect("scanned"),
        Scan::Unchanged
    );
    assert_eq!(model.times(), 1, "the same words are not paid for twice");

    save_again(&pool, "durability", &format!("{SENTENCE} It is fsynced.")).await;
    assert_eq!(
        scan_next(&pool, &Stores::postgres(&pool), &model)
            .await
            .expect("scanned"),
        Scan::Read { suggested: 0 },
        "a term already waiting is not suggested again"
    );
    assert_eq!(model.times(), 2);
}

#[tokio::test]
async fn a_suggestion_waits_in_the_inbox_and_accepting_it_defines_the_term() {
    let pool = fresh_database().await;
    publish(&pool, "durability", SENTENCE).await;
    scan_next(
        &pool,
        &Stores::postgres(&pool),
        &Scripted::naming("write-ahead log"),
    )
    .await
    .expect("scanned");

    let mut waiting = Vec::new();
    inbox::add_proposals(&pool, &Stores::postgres(&pool), &mut waiting)
        .await
        .expect("inbox");
    assert_eq!(waiting[0].tool, "glossary.add");
    assert_eq!(waiting[0].args["term"], "write-ahead log");
    let defined: i64 = sqlx::query_scalar("select count(*) from glossary_terms")
        .fetch_one(&pool)
        .await
        .expect("counted");
    assert_eq!(defined, 0, "nothing is public before the owner says so");

    let proposal = proposals::pending(&*Stores::postgres(&pool).proposals)
        .await
        .expect("pending")
        .remove(0);
    assert_eq!(proposal.payload["quote"], SENTENCE);
    let accepted = proposals::accept(
        &pool,
        &Stores::postgres(&pool),
        &Desk(pool.clone()),
        proposal.id,
    )
    .await
    .expect("accepted");

    assert_eq!(accepted.state, ProposalState::Accepted);
    assert!(accepted.journal_id.is_some(), "Undo has a row to work from");
    let term: String = sqlx::query_scalar("select term from glossary_terms")
        .fetch_one(&pool)
        .await
        .expect("defined");
    assert_eq!(term, "write-ahead log");
}

#[tokio::test]
async fn a_turned_down_term_is_not_suggested_from_another_page() {
    let pool = fresh_database().await;
    publish(&pool, "durability", SENTENCE).await;
    let model = Scripted::naming("write-ahead log");
    scan_next(&pool, &Stores::postgres(&pool), &model)
        .await
        .expect("scanned");
    let proposal = proposals::pending(&*Stores::postgres(&pool).proposals)
        .await
        .expect("pending")
        .remove(0);
    assert!(
        Stores::postgres(&pool)
            .proposals
            .reject(ProposalId(proposal.id))
            .await
            .expect("rejected")
    );

    publish(&pool, "recovery", SENTENCE).await;

    assert_eq!(
        scan_next(&pool, &Stores::postgres(&pool), &model)
            .await
            .expect("scanned"),
        Scan::Read { suggested: 0 }
    );
}

#[tokio::test]
async fn a_page_whose_answer_is_never_readable_is_given_up_until_its_words_change() {
    let pool = fresh_database().await;
    publish(&pool, "durability", SENTENCE).await;
    let model = Scripted {
        answer: "Sorry, no.".to_owned(),
        asked: AtomicUsize::new(0),
    };

    for _ in 0..5 {
        scan_next(&pool, &Stores::postgres(&pool), &model)
            .await
            .expect("scanned");
        sqlx::query("update glossary_scans set scanned_at = now() - interval '7 hours'")
            .execute(&pool)
            .await
            .expect("hours pass");
    }
    assert_eq!(model.times(), 3);

    save_again(&pool, "durability", &format!("{SENTENCE} It is fsynced.")).await;
    scan_next(&pool, &Stores::postgres(&pool), &model)
        .await
        .expect("scanned");
    assert_eq!(model.times(), 4, "new words are a new chance");
}

#[tokio::test]
async fn a_rate_limit_is_not_held_against_the_page() {
    struct Limited;
    impl TextModel for Limited {
        async fn complete(&self, _request: AiRequest) -> Result<ModelAnswer, AppError> {
            Err(AppError::AiRateLimited("try again in 40 s".to_owned()))
        }
    }
    let pool = fresh_database().await;
    publish(&pool, "durability", SENTENCE).await;

    assert!(
        scan_next(&pool, &Stores::postgres(&pool), &Limited)
            .await
            .is_err()
    );

    let next = scan_next(
        &pool,
        &Stores::postgres(&pool),
        &Scripted::naming("write-ahead log"),
    )
    .await;
    assert_eq!(next.expect("scanned"), Scan::Read { suggested: 1 });
}

#[tokio::test]
async fn no_page_is_read_while_suggestions_from_publishing_are_off() {
    let pool = fresh_database().await;
    publish(&pool, "durability", SENTENCE).await;
    let off = InboxSettings {
        publishing: false,
        ..InboxSettings::default()
    };
    inbox_settings::save(&pool, &off).await.expect("saved");
    let model = Scripted::naming("write-ahead log");

    assert_eq!(
        scan_next(&pool, &Stores::postgres(&pool), &model)
            .await
            .expect("scanned"),
        Scan::Off
    );
    assert_eq!(model.times(), 0);
}
