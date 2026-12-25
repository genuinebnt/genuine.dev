//! What the readers' helper may see and spend (docs/AGENT-PLAN.md §42.1), against a real Postgres: none of its tools returns
//! a word of a draft or of the owner's memory, a question already answered is not paid for again, and readers stop at their
//! own share of the month.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `public_retrieval.rs`.

mod support;

use agent_core::{CallId, RunId};
use agent_ports::ToolContext;
use axum::body::{Body, to_bytes};
use axum::http::{Request, StatusCode};
use genuine_dev::api::AppState;
use genuine_dev::domain::{AiFeature, AiFeatures, AiSettings};
use genuine_dev::infra::agent::guest_answers::{self, Asked};
use genuine_dev::infra::agent::memory;
use genuine_dev::infra::ai_usage;
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;

use support::{fresh_database, stores};

/// In the draft and in a note the owner keeps, and nowhere a reader can look.
const SECRET: &str = "zanzibarquartz";

async fn post(pool: &PgPool, slug: &str, status: &str, text: &str) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, search_text, status, published_at)
         values ($1, $2, 'post', $3, $4, $4, $4, $5, case when $5 = 'published' then now() end)",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(format!("About {slug}"))
    .bind(text)
    .bind(status)
    .execute(pool)
    .await
    .expect("a post");
}

async fn site() -> (PgPool, AppState) {
    let pool = fresh_database().await;
    post(
        &pool,
        "queues",
        "published",
        "A queue keeps the order of things.",
    )
    .await;
    post(
        &pool,
        "unready",
        "draft",
        &format!("Queues and {SECRET}, not yet public."),
    )
    .await;
    memory::keep(
        &stores(&pool),
        &format!("Writes about queues for {SECRET}"),
        true,
        None,
    )
    .await
    .expect("a note")
    .expect("not refused");
    let features = AiFeatures {
        enabled_opt_in: [AiFeature::Companion].into(),
        monthly_cap_cents: 1_000,
        guest_monthly_percent: 10,
        ..AiFeatures::default()
    };
    sqlx::query("insert into site_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value")
        .bind(ai_usage::SETTINGS_KEY)
        .bind(serde_json::to_value(&features).expect("settings"))
        .execute(&pool)
        .await
        .expect("the helper is on");
    let state = AppState::new(pool.clone());
    (pool, state)
}

async fn ask(state: &AppState, body: Value) -> (StatusCode, String) {
    let request = Request::post("/api/agent/guest/ask")
        .header("content-type", "application/json")
        .body(Body::from(body.to_string()))
        .expect("a request");
    let response = genuine_dev::api::router()
        .with_state(state.clone())
        .oneshot(request)
        .await
        .expect("a response");
    let status = response.status();
    let bytes = to_bytes(response.into_body(), 1 << 20)
        .await
        .expect("a body");
    (status, String::from_utf8_lossy(&bytes).into_owned())
}

#[tokio::test(flavor = "multi_thread")]
async fn no_tool_of_the_readers_helper_returns_a_draft_or_the_owners_notes() {
    let (_pool, state) = site().await;
    let roster = state.agent_domains.guest_roster();
    let mut looked_in = 0;

    for tool in &roster.tools {
        let name = tool.descriptor().name.to_string();
        for query in [SECRET, "queues", "queue order"] {
            let context = ToolContext::detached(
                RunId(Uuid::now_v7()),
                CallId::new("c").expect("an id"),
                "k".into(),
            );
            // Every argument any of them takes; a tool ignores or refuses the ones it does not know.
            let args = json!({ "query": query, "limit": 20 });
            let args = if name.starts_with("site.list") {
                json!({})
            } else {
                args
            };
            let Ok(answer) = tool.call(context, args).await else {
                continue;
            };
            looked_in += 1;
            let said = format!("{answer:?}");
            assert!(
                !said.contains(&format!("and {SECRET}")),
                "{name} told a draft: {said}"
            );
            assert!(!said.contains("unready"), "{name} named a draft: {said}");
            assert!(
                !said.contains("Writes about queues"),
                "{name} told a note: {said}"
            );
        }
    }

    assert!(
        looked_in >= 6,
        "the tools were really asked, not only refused: {looked_in}"
    );
    assert!(!roster.system_prompt.contains(SECRET));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_draft_is_not_there_for_a_reader_who_names_it() {
    let (_pool, state) = site().await;
    let (status, said) = ask(
        &state,
        json!({ "slug": "unready", "question": "What is this?" }),
    )
    .await;
    // The site's answer for any page that is not public, as when its address is opened.
    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(said, json!({ "error": "This is not public." }).to_string());
    // The published one gets past the post check, so the refusal above is about the draft and not the route.
    let (status, _) = ask(
        &state,
        json!({ "slug": "queues", "question": "What is this?" }),
    )
    .await;
    assert_ne!(status, StatusCode::FORBIDDEN);
    assert_ne!(status, StatusCode::NOT_FOUND);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_question_already_answered_is_answered_again_without_a_model_until_a_post_changes() {
    let (pool, state) = site().await;
    // No model key is set in this database, so an answer can only be the kept one.
    let instructions = state.agent_domains.guest_roster().system_prompt;
    let prompt = guest_answers::plain_question("What is a queue?");
    let key = guest_answers::key(
        &pool,
        &Asked {
            instructions: &instructions,
            model: &AiSettings::default_unconfigured().model,
            reading: None,
            prompt: &prompt,
        },
    )
    .await
    .expect("a key");
    guest_answers::keep(&pool, &key, "First in, first out.")
        .await
        .expect("kept");

    let (status, said) = ask(&state, json!({ "question": "  what is a QUEUE " })).await;
    assert_eq!(status, StatusCode::OK, "{said}");
    assert!(
        said.contains("First in, first out.") && said.contains("\"done\""),
        "{said}"
    );
    let runs: i64 = sqlx::query_scalar("select count(*) from agent_runs")
        .fetch_one(&pool)
        .await
        .expect("runs");
    assert_eq!(runs, 0, "nothing ran");

    post(&pool, "stacks", "published", "A stack does not.").await;
    let (status, said) = ask(&state, json!({ "question": "what is a queue" })).await;
    assert!(!said.contains("First in, first out."), "{said}");
    assert_ne!(status, StatusCode::OK);
}

#[tokio::test(flavor = "multi_thread")]
async fn an_old_answer_is_not_given_and_is_cleared() {
    let pool = fresh_database().await;
    guest_answers::keep(&pool, "k", "Old words")
        .await
        .expect("kept");
    assert_eq!(
        guest_answers::find(&pool, "k")
            .await
            .expect("find")
            .as_deref(),
        Some("Old words")
    );
    sqlx::query("update agent_guest_answers set made_at = now() - interval '8 days'")
        .execute(&pool)
        .await
        .expect("aged");
    assert_eq!(guest_answers::find(&pool, "k").await.expect("find"), None);
    assert_eq!(guest_answers::purge(&pool).await.expect("purge"), 1);
}

#[tokio::test(flavor = "multi_thread")]
async fn readers_stop_at_their_share_of_the_month_and_the_owner_does_not() {
    let (pool, state) = site().await;
    sqlx::query("insert into ai_calls (feature, label, input_tokens, output_tokens, cost_usd) values ('companion', 'q', 1, 1, 1.0)")
        .execute(&pool)
        .await
        .expect("spent");

    let (status, said) = ask(&state, json!({ "question": "What is a queue?" })).await;
    assert_eq!(status, StatusCode::FORBIDDEN, "{said}");
    assert!(said.contains("paused"), "{said}");
    ai_usage::admit(&pool, AiFeature::Rewrite)
        .await
        .expect("the owner's features go on");
}

#[tokio::test(flavor = "multi_thread")]
async fn one_sitting_runs_out_of_questions_before_its_address_does() {
    let (pool, state) = site().await;
    let mut generous = ai_usage::load_features(&pool).await;
    generous.guest_per_ip_per_hour = 200;
    sqlx::query("update site_settings set value = $2 where key = $1")
        .bind(ai_usage::SETTINGS_KEY)
        .bind(serde_json::to_value(&generous).expect("settings"))
        .execute(&pool)
        .await
        .expect("saved");
    // The burst guard is per minute, so the sitting is filled through the limiter itself.
    for _ in 0..30 {
        state
            .rate_limiter
            .check(
                "ai:guest-sitting:tab-1:unknown",
                30,
                std::time::Duration::from_secs(86_400),
            )
            .expect("room");
    }
    let (status, _) = ask(&state, json!({ "question": "Again?", "session": "tab-1" })).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    let (status, _) = ask(&state, json!({ "question": "Again?", "session": "tab-2" })).await;
    assert_ne!(status, StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_question_nobody_could_answer_is_not_counted_against_the_readers_day() {
    let (pool, state) = site().await;
    sqlx::query("insert into site_settings (key, value) values ('ai_settings', $1)")
        .bind(json!({ "provider": "anthropic", "model": "strong", "api_keys": { "anthropic": "not-a-key" } }))
        .execute(&pool)
        .await
        .expect("a model");
    // A server that is going down takes no run, as a full one does not.
    state.guest_hub.0.drain(std::time::Duration::ZERO).await;

    let (status, said) = ask(&state, json!({ "question": "What is a queue?" })).await;

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE, "{said}");
    for _ in 0..50 {
        let kept: i64 = sqlx::query_scalar("select count(*) from agent_runs")
            .fetch_one(&pool)
            .await
            .expect("a count");
        if kept == 0 {
            return;
        }
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }
    panic!("the refused question still counts");
}
